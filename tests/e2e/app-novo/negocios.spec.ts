import { expect, test } from "@playwright/test"
import {
  COMUNIDADE_VILA_AJURICABA,
  criarPersona,
  registrarDiagnosticoDeFalha,
  telefoneSintetico,
  textoUnico,
} from "./apoio"

registrarDiagnosticoDeFalha()

test("lista de negócios abre a ficha, salva, indica e sugere um negócio", async ({
  page,
  baseURL,
}) => {
  // A Climatiza Manaus (seed) só é visível para membros aprovados da Vila Ajuricaba.
  await criarPersona(page, baseURL, {
    prefixo: "negocios",
    comunidade: COMUNIDADE_VILA_AJURICABA,
  })

  await page.goto("/app/negocios")
  await expect(
    page.getByRole("heading", { name: /Negócios|Veja o trabalho/, level: 1 }),
  ).toBeVisible()
  const linha = page.getByRole("button", { name: /Climatiza Manaus/ }).first()
  await expect(linha).toBeVisible()
  await linha.click()
  await expect(page).toHaveURL(/\/app\/negocio\/[0-9a-f-]+/)
  await expect(page.getByRole("heading", { name: "Climatiza Manaus", level: 1 })).toBeVisible()

  const salvar = page.waitForResponse(
    (resposta) =>
      resposta.request().method() === "POST" &&
      /\/api\/app\/negocios\/[0-9a-f-]+\/salvo/.test(resposta.url()) &&
      resposta.ok(),
  )
  await page.getByRole("button", { name: "Salvar", exact: true }).last().click()
  await salvar
  await expect(page.getByRole("button", { name: "Remover dos salvos" }).last()).toBeVisible()

  await page.getByRole("button", { name: "Já usei, indico", exact: true }).click()
  const nota = textoUnico("Instalou o ar-condicionado no prazo e cobrou o combinado:")
  await page
    .getByPlaceholder("O que fizeram, se cumpriram o combinado, se voltaria a chamar")
    .fill(nota)
  await page.getByRole("dialog").getByRole("button", { name: "Indicar", exact: true }).click()
  await expect(page.getByText("Indicação registrada.", { exact: true })).toBeVisible()
  await expect(page.getByText(/^\d+ (família indica|famílias indicam)$/).first()).toBeVisible()
  await expect(page.getByText("Você indicou. Obrigado por ajudar outras famílias.")).toBeVisible()
  await expect(page.getByText("Sua nota aparece sem seu nome", { exact: true })).toBeVisible()

  await page.goto("/app/negocios")
  await page.getByRole("button", { name: "Sugerir um negócio" }).click()
  await page.waitForURL(/\/app\/negocios\/sugerir/)
  await expect(page.getByRole("heading", { name: "Sugerir um negócio", level: 1 })).toBeVisible()

  const nome = textoUnico("Padaria 11a")
  await page.getByLabel("Nome do negócio").fill(nome)
  await page.getByLabel("Categoria").selectOption("alimentacao")
  await page.getByLabel("Bairro").fill("Centro")
  await page.getByLabel("Telefone do negócio").fill(telefoneSintetico())
  await page.getByRole("button", { name: "Enviar sugestão" }).click()

  await expect(page.getByRole("heading", { name: "Recebemos sua sugestão" })).toBeVisible()
  await expect(page.getByText(nome, { exact: true })).toBeVisible()
  await expect(page.getByText("Recebida", { exact: true }).first()).toBeVisible()
})
