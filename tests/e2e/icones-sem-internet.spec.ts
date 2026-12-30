import { expect, test } from "@playwright/test"

// Os ícones vêm de um arquivo só. Um ícone que aparece depois de a internet cair
// precisa ser desenhado do que o navegador já guardou, sem pedir o arquivo de novo.
test("ícone que aparece sem internet é desenhado", async ({ page, context }) => {
  await page.goto("/app/entrar")
  const arquivo = page.locator('link[rel="preload"][href*="icones-"]')
  await expect(arquivo).toHaveCount(1)
  const endereco = await arquivo.getAttribute("href")
  await expect(page.locator(`use[href^="${endereco}"]`).first()).toBeAttached()

  const altura = (nome: string) =>
    page.evaluate(
      async ([url, icone]) => {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
        svg.setAttribute("viewBox", "0 0 960 960")
        const uso = document.createElementNS("http://www.w3.org/2000/svg", "use")
        uso.setAttribute("href", `${url}#${icone}`)
        svg.append(uso)
        document.body.append(svg)
        await new Promise((pronto) => setTimeout(pronto, 500))
        return uso.getBBox().height
      },
      [endereco, nome] as const,
    )
  await context.setOffline(true)
  expect(await altura("cloud_off")).toBeGreaterThan(0)
  expect(await altura("thumb_up")).toBeGreaterThan(0)
})
