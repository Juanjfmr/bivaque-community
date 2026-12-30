import { expect, test } from "@playwright/test"
import {
  criarAnuncio,
  criarPersona,
  criarPersonaEmOutroContexto,
  enviarMensagem,
  escolherFotosDoAnuncio,
  idDaUrl,
  lerCorpoDaApi,
  registrarDiagnosticoDeFalha,
  textoUnico,
} from "./apoio"

registrarDiagnosticoDeFalha()

test("anunciar com foto, outra conta demonstra interesse, responder e o aviso abrir a conversa", async ({
  page,
  browser,
  baseURL,
}) => {
  const vendedora = await criarPersona(page, baseURL, { prefixo: "desapego-a" })
  const titulo = textoUnico("Sofá de três lugares")
  const anuncioId = await criarAnuncio(page, {
    titulo,
    descricao: textoUnico("Sofá usado em bom estado, retirada no Centro"),
  })

  const comprador = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "desapego-b",
  })
  try {
    await comprador.page.goto(`/app/anuncio/${anuncioId}`)
    await expect(comprador.page.getByRole("heading", { name: titulo, level: 1 })).toBeVisible()
    await comprador.page.getByRole("button", { name: "Tenho interesse" }).click()
    await comprador.page.waitForURL(/\/app\/conversa\/[0-9a-f-]+/)
    const conversaId = idDaUrl(comprador.page, /\/app\/conversa\/([0-9a-f-]+)/)
    await expect(
      comprador.page.getByRole("heading", { name: vendedora.nome, level: 1 }),
    ).toBeVisible()

    const pergunta = textoUnico("Ainda está disponível para retirada?")
    await enviarMensagem(comprador.page, pergunta)

    await page.goto("/app/conversas")
    await expect(page.getByRole("heading", { name: "Conversas", level: 1 })).toBeVisible()
    await page
      .getByRole("button", { name: new RegExp(comprador.persona.nome) })
      .first()
      .click()
    await page.waitForURL(new RegExp(`/app/conversa/${conversaId}`))
    await expect(page.getByText(pergunta, { exact: true })).toBeVisible()

    const resposta = textoUnico("Está sim. Pode retirar no Centro hoje.")
    await enviarMensagem(page, resposta)

    // A resposta de uma conversa de anúncio precisa gerar `direct_message` com
    // destino `/app/conversa/<id>`; hoje só a conversa de pergunta de evento
    // notifica (ver relatório 11a).
    await comprador.page.goto("/app/avisos")
    await expect(
      comprador.page.getByRole("heading", { name: "Notificações", exact: true }),
    ).toBeVisible()
    const aviso = comprador.page.getByText(`${vendedora.nome} enviou uma mensagem direta`, {
      exact: true,
    })
    await expect(aviso).toBeVisible()
    await aviso.click()
    await expect(comprador.page).toHaveURL(new RegExp(`/app/conversa/${conversaId}$`))
    await expect(comprador.page.getByText(resposta, { exact: true })).toBeVisible()
  } finally {
    await comprador.context.close()
  }
})

test("duas fotos, condição, pagamento, prazo que termina, renovar e avisar de golpe", async ({
  page,
  browser,
  baseURL,
}) => {
  await criarPersona(page, baseURL, { prefixo: "desapego-prazo-a" })
  const titulo = textoUnico("Ventilador de teto")
  await page.goto("/app/anunciar")
  await escolherFotosDoAnuncio(page, 2)
  await page.getByLabel("O que é").fill(titulo)
  await page.getByLabel("Preço em reais").fill("80")
  await page.getByRole("button", { name: "Precisa de reparo", exact: true }).click()
  await page.getByRole("button", { name: /Mudar$/ }).click()
  await page.getByRole("button", { name: "Só Pix", exact: true }).click()
  await page.getByLabel("Bairro da retirada").fill("Centro")
  // Sem descrição: o campo é opcional.
  await page.getByRole("button", { name: "Publicar", exact: true }).click()
  await page.waitForURL(/\/app\/anuncio\/[0-9a-f-]+/)
  const anuncioId = idDaUrl(page, /\/app\/anuncio\/([0-9a-f-]+)/)
  await expect(page.getByText("1 de 2", { exact: true })).toBeVisible()
  await expect(page.getByText("Precisa de reparo", { exact: true })).toBeVisible()
  await expect(page.getByText("Só Pix", { exact: true })).toBeVisible()

  const outra = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "desapego-prazo-b",
  })
  try {
    // A outra conta avisa de golpe com o motivo próprio do anúncio.
    await outra.page.goto(`/app/anuncio/${anuncioId}`)
    await outra.page.getByRole("button", { name: "Algo está estranho? Avise a gente" }).click()
    await outra.page.getByText("Parece golpe", { exact: true }).click()
    await outra.page.getByRole("button", { name: "Enviar aviso" }).click()
    await expect(outra.page.getByText("Recebemos sua denúncia. Vamos analisar.")).toBeVisible()
    const denuncias = JSON.stringify(await lerCorpoDaApi(outra.page, "/api/app/denuncias"))
    expect(denuncias).toContain("Parece golpe")

    // O prazo passou: sai da lista e do link, e só o dono é perguntado.
    const cabecalhos = { origin: new URL(page.url()).origin, "x-bivaque-app": "bivaque-spa" }
    const vencer = await page.request.patch(`/api/app/mercado/${anuncioId}`, {
      headers: cabecalhos,
      data: {
        titulo,
        bairro: "Centro",
        preco: "80",
        categoria: "outros",
        condicao: "needs_repair",
        disponivelAte: "2020-01-01",
      },
    })
    expect(vencer.status()).toBe(200)
    const lista = () => lerCorpoDaApi(outra.page, "/api/app/mercado?tipo=item&limite=50")
    expect(JSON.stringify(await lista())).not.toContain(anuncioId)
    await outra.page.reload()
    await expect(outra.page.getByText("O prazo deste anúncio terminou")).toBeVisible()
    const alheia = await outra.page.request.post(`/api/app/mercado/${anuncioId}/renovar`, {
      headers: cabecalhos,
    })
    expect(alheia.status()).toBe(404)

    await page.goto("/app/comunidade?aba=desapegos")
    await expect(page.getByRole("heading", { name: `${titulo}: já vendeu?` })).toBeVisible()
    await page.getByRole("button", { name: "Ainda não, renovar" }).click()
    await expect(page.getByText(/^De volta à lista até /)).toBeVisible()
    await expect(page.getByRole("heading", { name: `${titulo}: já vendeu?` })).toHaveCount(0)
    expect(JSON.stringify(await lista())).toContain(anuncioId)

    // Remover uma foto na edição não perde a outra.
    await page.goto(`/app/anuncio/${anuncioId}/editar`)
    await page.getByRole("button", { name: "Remover foto 1" }).click()
    await page.getByRole("button", { name: "Salvar alterações" }).click()
    await expect(page.getByText("Anúncio atualizado.")).toBeVisible()
    const detalhe = (await lerCorpoDaApi(page, `/api/app/mercado/${anuncioId}`)) as {
      anuncio: { fotos: readonly string[]; pagamento: string | null; descricao: string | null }
    }
    expect(detalhe.anuncio.fotos).toHaveLength(1)
    expect(detalhe.anuncio.pagamento).toBe("pix")
    expect(detalhe.anuncio.descricao).toBeNull()
  } finally {
    await outra.context.close()
  }
})
