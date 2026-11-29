import { expect, test } from "@playwright/test"

for (const tela of ["inicio", "busca?q=escola"]) {
  test(`sessão vencida em ${tela} leva à entrada`, async ({ page }) => {
    await page.route("**/api/app/**", (rota) =>
      rota.fulfill({ status: 401, json: { error: "unauthorized" } }),
    )
    await page.goto(`/app/${tela}`)
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/app/entrar" && url.searchParams.get("redirect") === `/app/${tela}`,
      { timeout: 30_000 },
    )
  })
}

for (const tela of ["inicio", "busca?q=escola"]) {
  test(`acesso negado em ${tela}`, async ({ page }) => {
    await page.route("**/api/app/**", (rota) => rota.fulfill({ status: 403 }))
    await page.goto(`/app/${tela}`)
    await expect(page.locator('[data-estado="negado"]')).toBeVisible()
    const tentarDeNovo = page.getByRole("button", { name: "Tentar de novo" })
    if (tela === "inicio") {
      await expect(
        page.locator('[data-tela="inicio"] > div.mt-4').getByRole("button", {
          name: "Tentar de novo",
        }),
      ).toHaveCount(0)
    } else {
      await expect(tentarDeNovo).toHaveCount(0)
    }
  })

  test(`falha de rede em ${tela} oferece nova tentativa`, async ({ page }) => {
    await page.route("**/api/app/**", (rota) => rota.abort())
    await page.goto(`/app/${tela}`)
    const erro =
      tela === "inicio"
        ? page.locator('[data-tela="inicio"] > div.mt-4 [data-estado="erro"]')
        : page.locator('[data-estado="erro"]')
    await expect(erro).toBeVisible()
    await expect(page.locator('[data-estado="sessao-vencida"]')).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible()
  })
}
