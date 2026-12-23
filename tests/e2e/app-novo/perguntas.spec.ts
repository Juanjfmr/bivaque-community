import { expect, test } from "@playwright/test"
import {
  criarPersona,
  criarPersonaEmOutroContexto,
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
