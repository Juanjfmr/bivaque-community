import { expect, test } from "@playwright/test"
import { criarPersona, registrarDiagnosticoDeFalha } from "./apoio"

registrarDiagnosticoDeFalha()

const PRIMEIRO_PASSO = "Fechar o frete e a descarga"

test("marcar um passo da Minha Mudança continua marcado ao reabrir", async ({ page, baseURL }) => {
  await criarPersona(page, baseURL, { prefixo: "mudanca" })
  await page.goto("/app/mudanca")

  const passo = page.getByRole("checkbox", { name: PRIMEIRO_PASSO })
  await expect(passo).toBeVisible()
  await expect(passo).not.toBeChecked()

  const gravacao = page.waitForResponse(
    (resposta) =>
      resposta.request().method() === "PATCH" &&
      resposta.url().includes("/api/app/mudanca") &&
      resposta.ok(),
  )
  await passo.click()
  await expect(passo).toBeChecked()
  await gravacao

  await page.reload()
  const depois = page.getByRole("checkbox", { name: PRIMEIRO_PASSO })
  await expect(depois).toBeVisible()
  await expect(depois).toBeChecked()
})
