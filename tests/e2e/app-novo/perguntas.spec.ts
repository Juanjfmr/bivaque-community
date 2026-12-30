import { expect, test } from "@playwright/test"
import {
  COMUNIDADE_VILA_AJURICABA,
  criarPersona,
  criarPersonaEmOutroContexto,
  lerCorpoDaApi,
  publicarPergunta,
  registrarDiagnosticoDeFalha,
  responderPergunta,
  textoUnico,
} from "./apoio"

registrarDiagnosticoDeFalha()

test("perguntar, outra conta responde e a autora marca a que resolveu", async ({
  page,
  browser,
  baseURL,
}) => {
  await criarPersona(page, baseURL, { prefixo: "pergunta-a" })
  const titulo = textoUnico("Qual eletricista atende no sábado?")
  const perguntaId = await publicarPergunta(page, titulo, "Centro, de preferência.")

  const outra = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "pergunta-b",
  })
  try {
    const resposta = textoUnico("O eletricista do Centro atendeu bem no sábado:")
    await responderPergunta(outra.page, perguntaId, resposta)

    await page.goto(`/app/pergunta/${perguntaId}`)
    await expect(page.getByRole("heading", { name: titulo })).toBeVisible()
    await expect(page.getByText(resposta, { exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Esta resposta resolveu" }).click()

    await expect(page.getByText("Resolvida", { exact: true })).toBeVisible()
    await expect(page.getByText("Resolveu a pergunta", { exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: "Esta resposta resolveu" })).toHaveCount(0)
  } finally {
    await outra.context.close()
  }
})

test("responder indicando um negócio: a autora vê o cartão, sem telefone, e quantas famílias seguem", async ({
  page,
  browser,
  baseURL,
}) => {
  // A Climatiza Manaus (seed) só é visível para membros aprovados da Vila Ajuricaba.
  await criarPersona(page, baseURL, {
    prefixo: "indica-a",
    comunidade: COMUNIDADE_VILA_AJURICABA,
  })
  const titulo = textoUnico("Quem conserta ar-condicionado?")
  const perguntaId = await publicarPergunta(page, titulo)
  await expect(page.getByText(/\d+ segue(m)?$/)).toHaveCount(0)

  const outra = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "indica-b",
    comunidade: COMUNIDADE_VILA_AJURICABA,
  })
  try {
    await outra.page.goto(`/app/pergunta/${perguntaId}`)
    await outra.page.getByRole("button", { name: "Indicar um negócio" }).click()
    const folha = outra.page.getByRole("dialog")
    await expect(folha.getByRole("heading", { name: "Quem você indica?" })).toBeVisible()
    await folha.getByLabel("Buscar negócio").fill("Climatiza")
    await folha.getByRole("button", { name: /Climatiza Manaus/ }).click()
    await expect(
      outra.page.getByRole("button", { name: "Tirar Climatiza Manaus da resposta" }),
    ).toBeVisible()
    await outra.page.getByRole("button", { name: "Enviar resposta" }).click()
    await expect(outra.page.getByRole("article").getByText("Indico este negócio.")).toBeVisible()
    await outra.page.getByRole("button", { name: `Seguir a pergunta: ${titulo}` }).click()
    await expect(outra.page.getByText(/1 segue$/)).toBeVisible()

    await page.goto(`/app/pergunta/${perguntaId}`)
    const resposta = page.getByRole("article").filter({ hasText: "Indico este negócio." })
    await expect(resposta.getByRole("button", { name: "Mandar no WhatsApp" })).toBeVisible()
    await expect(page.getByText(/1 segue$/)).toBeVisible()
    const corpo = JSON.stringify(await lerCorpoDaApi(page, `/api/app/perguntas/${perguntaId}`))
    expect(corpo).toContain("Climatiza Manaus")
    expect(corpo, "a resposta nunca traz telefone").not.toMatch(/telefone|phone|\+55\d{10}/i)

    await resposta.getByRole("button", { name: /Climatiza Manaus/ }).click()
    await expect(page.getByRole("heading", { name: "Climatiza Manaus", level: 1 })).toBeVisible()

    // Na lista do celular, a pergunta traz o trecho da resposta, sem dizer quem respondeu.
    if ((page.viewportSize()?.width ?? 0) < 1000) {
      await page.goto("/app/comunidade?filtro=minhas")
      const linha = page.locator(`[data-pergunta="${perguntaId}"]`)
      await expect(linha.getByText("Indico este negócio.")).toBeVisible()
      await expect(linha.getByText(outra.persona.nome)).toHaveCount(0)
    }
  } finally {
    await outra.context.close()
  }
})
