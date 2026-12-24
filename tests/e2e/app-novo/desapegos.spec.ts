import { expect, test } from "@playwright/test"
import {
  criarAnuncio,
  criarPersona,
  criarPersonaEmOutroContexto,
  enviarMensagem,
  idDaUrl,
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
    await expect(comprador.page.getByRole("heading", { name: "Avisos", level: 1 })).toBeVisible()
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
