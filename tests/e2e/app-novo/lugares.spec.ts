import { expect, test } from "@playwright/test"
import {
  CIDADE_RIO,
  criarPersona,
  criarPersonaEmOutroContexto,
  marca,
  registrarDiagnosticoDeFalha,
  semearLugares,
} from "./apoio"

registrarDiagnosticoDeFalha()

test("saúde e escolas: da busca à lista com filtros e à página do lugar", async ({
  page,
  browser,
  baseURL,
}) => {
  // Sem conta, nem a lista nem a API abrem.
  await page.goto("/app/lugares?area=saude")
  await expect(
    page
      .getByRole("link", { name: /Entrar/ })
      .or(page.getByRole("button", { name: /Entrar/ }))
      .first(),
  ).toBeVisible()
  await expect(page.getByLabel("Buscar em saúde e escolas")).toHaveCount(0)
  expect((await page.request.get("/api/app/lugares?area=saude")).status()).toBe(401)

  const palavra = `Zeta${marca().replace(/[^a-z0-9]/g, "")}`
  const semeadura = await semearLugares(palavra)
  try {
    await criarPersona(page, baseURL, { prefixo: "lugares" })
    await page.goto(`/app/busca?q=${palavra}`)
    const bloco = page.getByRole("region", { name: "Saúde e escolas" })
    await expect(bloco.getByText("Fonte sintética de teste")).toBeVisible()
    await bloco.getByRole("button", { name: "Ver os 5 lugares" }).click()

    await page.waitForURL(/\/app\/lugares\?q=/)
    await expect(page.getByRole("status")).toContainText("5 lugares")
    await page.getByLabel("Especialidade").selectOption("Pediatra")
    await expect(page.getByRole("status")).toContainText("3 lugares")
    await page.getByLabel("Bairro").selectOption("Centro")
    await expect(page.getByRole("status")).toContainText("2 lugares")
    await page.getByRole("switch", { name: "Só SUS e rede pública" }).click()
    await expect(page.getByRole("status")).toContainText("1 lugar")

    await page.getByRole("button", { name: new RegExp(`Posto ${palavra}`) }).click()
    await page.waitForURL(/\/app\/lugar\/[0-9a-f-]+$/)
    await expect(page.getByRole("heading", { name: `Posto ${palavra}`, level: 1 })).toBeVisible()
    await expect(page.getByText("Este lugar ainda não confirmou os dados")).toBeVisible()
    await expect(page.getByText(/Fonte: Fonte sintética de teste, em 22\/12\/2026/)).toBeVisible()
    await expect(page.getByText("Número da lista oficial, não verificado")).toBeVisible()
    const id = page.url().split("/").at(-1)

    // Voltar devolve a lista com os filtros que estavam ligados.
    await page.getByRole("button", { name: "Voltar" }).click()
    await expect(page.getByLabel("Bairro")).toHaveValue("Centro")
    await expect(page.getByRole("status")).toContainText("1 lugar")

    await page.goto(`/app/lugar/${id}`)
    await page.getByRole("button", { name: "Perguntar às famílias" }).click()
    await expect(page.getByLabel("Sua pergunta")).toHaveValue(`Alguém conhece Posto ${palavra}?`)

    // Quem é de outra cidade não acha nem abre pelo endereço.
    const outra = await criarPersonaEmOutroContexto(browser, page, baseURL, {
      prefixo: "lugares-rio",
      cidade: CIDADE_RIO,
    })
    await outra.page.goto(`/app/lugar/${id}`)
    await expect(outra.page.getByText("Lugar não encontrado")).toBeVisible()
    await outra.context.close()
  } finally {
    await semeadura.apagar()
  }
})
