import { expect, type Page, test } from "@playwright/test"

// O que só o navegador prova, com a mesma API simulada das fotos: o aviso rápido não cobre os
// botões de baixo e a tela volta sozinha quando a internet volta. Dados sintéticos.

const NEGOCIOS = ["Cantina da Rosa", "Marcenaria Rio Negro", "Clima Frio"].map((nome, i) => ({
  id: `a000000${i}-0000-4000-8000-000000000001`,
  nome,
  categoria: "alimentacao",
  categoriaNome: "Alimentação",
  descricao: null,
  reivindicado: false,
  indicacoes: 0,
  salvo: false,
}))

const INDICACAO = {
  id: "i1",
  nota: null,
  bairro: null,
  dia: "2026-03-10",
  mostrarBairro: false,
  notaOcultada: false,
}

const RESPOSTAS: Readonly<Record<string, unknown>> = {
  "/api/app/entry/progress": {
    autenticado: true,
    conta: "c".repeat(32),
    aceite: true,
    progresso: { versao: 3, etapa: "inicio", estado: {} },
  },
  "/api/app/entry/verification": { nivel: 1, status: "verified", membroDaCidade: true },
  "/api/app/negocios": {
    negocios: NEGOCIOS,
    categorias: [{ id: "alimentacao", nome: "Alimentação" }],
    cidade: "Manaus",
    proximo: null,
  },
  "/api/app/voce/indicacoes": { indicacoes: [] },
}

async function simularApi(page: Page) {
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    (route) => {
      const caminho = new URL(route.request().url()).pathname
      if (/^\/api\/app\/negocios\/[^/]+\/indicacoes$/.test(caminho)) {
        if (route.request().method() !== "GET")
          return route.fulfill({ status: 201, json: { indicacao: INDICACAO } })
        return route.fulfill({
          json: {
            total: 0,
            indicacoes: [],
            minhaIndicacao: null,
            podeIndicar: true,
            proximo: null,
          },
        })
      }
      const corpo = RESPOSTAS[caminho]
      return corpo ? route.fulfill({ json: corpo }) : route.fulfill({ status: 404, json: {} })
    },
  )
}

for (const [aparelho, viewport] of [
  ["celular", { width: 360, height: 740 }],
  ["computador", { width: 1280, height: 800 }],
] as const) {
  test(`o aviso de quem indicou não cobre os botões, no ${aparelho}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await simularApi(page)
    await page.goto("/app/indicar")
    const indicar = page.getByRole("button", { name: "Já usei, indico" })
    await expect(indicar).toBeEnabled()
    await indicar.click()
    const aviso = page.locator(".ds-aviso")
    await expect(aviso).toBeVisible()
    await expect(aviso).toContainText("Você indicou")
    await expect(indicar).toBeEnabled()
    for (const nome of ["Não usei", "Já usei, indico"]) {
      const botao = await page.getByRole("button", { name: nome }).boundingBox()
      const caixa = await aviso.boundingBox()
      if (botao === null || caixa === null) throw new Error("sem medida na tela")
      const separados =
        caixa.y + caixa.height <= botao.y ||
        caixa.y >= botao.y + botao.height ||
        caixa.x >= botao.x + botao.width ||
        caixa.x + caixa.width <= botao.x
      expect(separados, `${nome} livre do aviso`).toBe(true)
    }
  })
}

test("sem internet, a aba que não carregou volta sozinha quando a internet volta", async ({
  page,
  context,
}) => {
  await simularApi(page)
  await page.goto("/app/")
  await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeVisible()
  await page.waitForLoadState("networkidle")
  await context.setOffline(true)
  await page.getByRole("button", { name: "Negócios", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeHidden()
  await expect(page.getByText("Cantina da Rosa").first()).toBeVisible()
})

test("aberto já sem internet, o app lê de novo quando ela volta", async ({ page }) => {
  await simularApi(page)
  // A primeira leitura falha pela rede; o navegador só avisa depois que a internet voltou.
  let fora = true
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    (route) => (fora ? route.abort("internetdisconnected") : route.fallback()),
  )
  await page.goto("/app/negocios")
  await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeVisible()
  fora = false
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  await expect(page.getByText("Cantina da Rosa").first()).toBeVisible()
})
