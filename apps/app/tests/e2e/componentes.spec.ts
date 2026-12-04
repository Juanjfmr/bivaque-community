import { expect, test } from "@playwright/test"

test("o catálogo de peças mostra ações acessíveis", async ({ page }) => {
  await page.goto("/app/previa/pecas")
  await expect(page.locator("h1")).toBeVisible()
  const icones = page.getByRole("region", { name: "Ícones" })
  await expect(icones.getByRole("button", { name: "Salvar", exact: true })).toBeVisible()
  await expect(icones.getByRole("button", { name: "Salvo", exact: true })).toBeVisible()
})
