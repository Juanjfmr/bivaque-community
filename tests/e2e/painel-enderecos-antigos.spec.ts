// Painel do operador: os endereços das telas antigas caem no painel novo, e quem não é operador
// segue para o app.
import { expect, test } from "@playwright/test"
import { seedSession, signInAs } from "./helpers/session"

const OPERATOR_EMAIL = "operador@bivaque.example.invalid"

test.describe("painel do operador: endereços antigos", () => {
  test("operador que abre a fila antiga do Guia cai na fila única", async ({ page }) => {
    await signInAs(page.context(), OPERATOR_EMAIL)
    await page.goto("/guide-queue")
    await expect(page).toHaveURL(/\/painel$/)
    await expect(page.getByRole("heading", { level: 1, name: "Fila" })).toBeVisible()
  })

  test("quem não é operador não abre o painel", async ({ page }) => {
    await seedSession(page.context())
    await page.goto("/painel")
    await expect(page).toHaveURL(/\/app\/comunidade/)
  })
})
