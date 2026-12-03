import { expect, test } from "@playwright/test"
import { simularVoce } from "./voce-ajuda"

test.use({ viewport: { width: 375, height: 812 } })

test("a leitura recusada após a exclusão preserva o recibo até sair da tela", async ({ page }) => {
  await simularVoce(page)
  const leitura = page.waitForRequest((r) => r.url().endsWith("/api/app/voce"))
  let liberar!: () => void
  const liberada = new Promise<void>((resolve) => {
    liberar = resolve
  })
  await page.route("**/api/app/voce", async (rota) => {
    await liberada
    await rota.fulfill({ status: 401, json: { autenticado: false } })
  })
  await page.goto("/app/apagar-conta")
  await leitura
  await page.getByLabel("Escreva APAGAR para confirmar").fill("APAGAR")
  await page.getByRole("button", { name: "Apagar minha conta" }).click()
  const recibo = page.locator('[data-tela="apagar-conta"] [role="status"]')
  await expect(recibo).toContainText("Pedido registrado")
  const recusada = page.waitForResponse(
    (r) => r.url().endsWith("/api/app/voce") && r.status() === 401,
  )
  liberar()
  await recusada
  await page.waitForLoadState("networkidle")
  await expect(recibo).toContainText("6 de dezembro de 2026")
  const entrada = page.waitForRequest((r) => {
    const url = new URL(r.url())
    return (
      r.isNavigationRequest() &&
      url.pathname === "/app/entrar" &&
      url.searchParams.get("redirect") === "/app/voce"
    )
  })
  await page.goto("/app/voce")
  await entrada
  await expect(page).toHaveURL((url) => url.pathname === "/app/entrar")
})
