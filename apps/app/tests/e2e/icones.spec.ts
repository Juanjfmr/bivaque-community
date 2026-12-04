import { expect, test } from "@playwright/test"

test("os ícones decorativos não alteram o nome acessível dos botões", async ({ page }) => {
  await page.goto("/app/previa/pecas")
  const icones = page.getByRole("region", { name: "Ícones" })
  for (const nome of ["Salvar", "Salvo"]) {
    const botao = icones.getByRole("button", { name: nome, exact: true })
    await expect(botao).toBeVisible()
    await expect(botao.locator('[aria-hidden="true"]')).toHaveCount(1)
  }
})
