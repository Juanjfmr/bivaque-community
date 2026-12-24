import { expect, test } from "@playwright/test"
import {
  abrirInteresse,
  criarAnuncio,
  criarPersona,
  criarPersonaEmOutroContexto,
  publicarPergunta,
  registrarDiagnosticoDeFalha,
  responderPergunta,
  textoUnico,
} from "./apoio"

registrarDiagnosticoDeFalha()

test("editar perfil, bloquear e a pessoa sumir dos avisos, ajuda enviada e pedir exclusão", async ({
  page,
  browser,
  baseURL,
}) => {
  await criarPersona(page, baseURL, { prefixo: "voce-a" })

  // Editar perfil: o nome novo aparece no resumo do Você.
  await page.goto("/app/voce?opcao=editar")
  await expect(page.getByRole("heading", { name: "Editar perfil e foto" })).toBeVisible()
  const nomeEditado = textoUnico("Nome 11a")
  await page.getByLabel("Nome de exibição").fill(nomeEditado)
  await page.getByLabel("Apresentação").fill("Perfil atualizado pela jornada 11a.")
  await page.getByRole("button", { name: "Salvar alterações" }).click()
  await expect(page.getByText("Perfil atualizado.", { exact: true })).toBeVisible()
  await page.goto("/app/voce")
  await expect(page.getByRole("heading", { name: nomeEditado, level: 1 })).toBeVisible()

  const outra = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "voce-b",
  })
  try {
    // A pergunta da conta A respondida por B gera o aviso que o bloqueio deve cortar.
    const perguntaId = await publicarPergunta(page, textoUnico("Onde achar chaveiro no Centro?"))
    await responderPergunta(
      outra.page,
      perguntaId,
      textoUnico("A chavearia da rua principal atende bem:"),
    )

    // A conversa entre as duas contas vem do interesse de B no anúncio de A.
    const anuncioId = await criarAnuncio(page, {
      titulo: textoUnico("Mesa de escritório"),
      comFoto: false,
    })
    const conversaId = await abrirInteresse(outra.page, anuncioId)

    await page.goto("/app/avisos")
    await expect(page.getByRole("heading", { name: "Avisos", level: 1 })).toBeVisible()
    await expect(
      page.getByText(`${outra.persona.nome} respondeu ao seu pedido de indicação`, {
        exact: true,
      }),
    ).toBeVisible()

    await page.goto("/app/conversas")
    await page
      .getByRole("button", { name: new RegExp(outra.persona.nome) })
      .first()
      .click()
    await page.waitForURL(new RegExp(`/app/conversa/${conversaId}`))
    await page.getByRole("button", { name: "Opções da conversa" }).click()
    await page.getByRole("menuitem", { name: `Bloquear ${outra.persona.nome}` }).click()
    await expect(
      page.getByText(
        `Você bloqueou ${outra.persona.nome}. A conversa fica fechada nos dois sentidos.`,
      ),
    ).toBeVisible()
    await expect(
      page.getByText(`Você bloqueou ${outra.persona.nome}`, { exact: true }),
    ).toBeVisible()

    await page.goto("/app/bloqueados")
    await expect(page.getByRole("heading", { name: "Pessoas bloqueadas" })).toBeVisible()
    await expect(page.getByText(outra.persona.nome)).toBeVisible()

    await page.goto("/app/avisos")
    await expect(page.getByRole("heading", { name: "Avisos", level: 1 })).toBeVisible()
    await expect(page.getByText(/respondeu ao seu pedido de indicação/)).toHaveCount(0)
    await expect(page.getByText("Nenhum aviso ainda")).toBeVisible()
  } finally {
    await outra.context.close()
  }

  // Ajuda enviada pela conta: sem contato, a resposta chega nos avisos.
  await page.goto("/app/voce?opcao=ajuda")
  await expect(page.getByRole("heading", { name: "Ajuda", level: 1 })).toBeVisible()
  await page.getByRole("button", { name: "Falar com a gente" }).click()
  await expect(page.getByRole("heading", { name: "Falar com a gente" })).toBeVisible()
  await page.getByText("Dúvida ou sugestão", { exact: true }).click()
  await page.getByLabel("O que aconteceu?").fill(textoUnico("Dúvida sintética sobre a jornada"))
  await page.getByRole("button", { name: "Enviar", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Mensagem enviada" })).toBeVisible()

  // Pedir exclusão da conta: o app não oferece cancelar o pedido.
  await page.goto("/app/voce?opcao=conta")
  await page.getByRole("button", { name: "Apagar a conta" }).click()
  await page.waitForURL(/\/apagar-conta/)
  await expect(page.getByRole("heading", { name: "Apagar a conta" })).toBeVisible()
  await page.getByLabel("Digite APAGAR para confirmar").fill("APAGAR")
  const apagar = page.getByRole("button", { name: "Apagar a conta" })
  await expect(apagar).toBeEnabled()
  await apagar.click()
  await expect(page.getByRole("heading", { name: "Pedido registrado" })).toBeVisible()
})
