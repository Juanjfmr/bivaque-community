import { expect, test } from "@playwright/test"
import { criarPersona, registrarDiagnosticoDeFalha, textoUnico } from "./apoio"

const TRANSPORTADORA = "a0000000-0000-4000-8000-000000000003"

registrarDiagnosticoDeFalha()

test("Guia lista, abre a referência, salva em Salvos e sugere uma atualização", async ({
  page,
  baseURL,
}) => {
  await criarPersona(page, baseURL, { prefixo: "guia" })

  await page.goto("/app/guia")
  await expect(page.getByRole("heading", { name: "Guia da cidade", level: 1 })).toBeVisible()
  const referencia = page.getByRole("button", { name: /Transportadora Ajuricaba/ }).first()
  await expect(referencia).toBeVisible()
  await referencia.click()
  await page.waitForURL(new RegExp(`/app/guia/${TRANSPORTADORA}`))
  await expect(
    page.getByRole("heading", { name: "Transportadora Ajuricaba", level: 1 }),
  ).toBeVisible()
  await expect(page.getByText("Mudanças locais e interestaduais", { exact: false })).toBeVisible()

  const salvo = page.waitForResponse(
    (resposta) =>
      resposta.request().method() === "PUT" &&
      resposta.url().includes(`/api/app/guia/${TRANSPORTADORA}/salvo`) &&
      resposta.ok(),
  )
  await page.getByRole("button", { name: "Salvar", exact: true }).click()
  await salvo
  await expect(page.getByRole("button", { name: "Remover dos salvos" })).toBeVisible()

  await page.goto("/app/salvos")
  await expect(page.getByRole("heading", { name: "Guia", level: 2 })).toBeVisible()
  await page
    .getByRole("button", { name: /Transportadora Ajuricaba/ })
    .first()
    .click()
  await page.waitForURL(new RegExp(`/app/guia/${TRANSPORTADORA}`))

  await page.getByRole("button", { name: "Sugerir atualização" }).click()
  await expect(page.getByRole("heading", { name: "Sugerir atualização" })).toBeVisible()
  await page
    .getByLabel("O que precisa mudar?")
    .fill(textoUnico("O telefone da transportadora mudou"))
  await page.getByRole("button", { name: "Enviar sugestão" }).click()
  await expect(page.getByRole("heading", { name: "Sugestão recebida" })).toBeVisible()
  await expect(
    page.getByText("O Bivaque vai analisar antes de atualizar a referência no Guia."),
  ).toBeVisible()
})
