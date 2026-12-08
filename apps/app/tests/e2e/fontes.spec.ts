import type { Page } from "@playwright/test"
import { expect, test } from "./apoio"

/**
 * As fontes: Plus Jakarta Sans (interface), Noto Serif (títulos), IBM Plex Mono
 * (metadados e códigos) e Material Symbols, hospedadas pelo próprio app (ADR §2;
 * pele Paper-Cut V5.5 do Lote 3). Nada de rede para fonte.
 */

type Pedido = { readonly url: string; readonly tipo: string }

async function comRegistro(page: Page, aoVisitar: () => Promise<void>) {
  const pedidos: Pedido[] = []
  const respostas: Array<{ url: string; status: number }> = []
  page.on("request", (requisicao) => {
    pedidos.push({ url: requisicao.url(), tipo: requisicao.resourceType() })
  })
  page.on("response", (resposta) => {
    if (resposta.url().includes("/fonts/")) {
      respostas.push({ url: resposta.url(), status: resposta.status() })
    }
  })
  await aoVisitar()
  return { pedidos, respostas }
}

/**
 * A origem do próprio app nesta execução. Antes era fixa em 3200; a bateria roda
 * em portas paralelas (PLAYWRIGHT_PORT), e a prova que importa é "do próprio
 * app", não "da porta 3200".
 */
function origemLocal(page: Page): string {
  return new URL(page.url()).origin
}

test.describe("fontes locais", () => {
  test("as três famílias carregam do próprio app, sem rede externa", async ({ page }) => {
    const { pedidos, respostas } = await comRegistro(page, async () => {
      await page.goto("/app/previa/pecas")
      // A carga é pedida, não presumida: a galeria pode não usar as três famílias
      // (a serifa saiu dela), e o navegador só baixa a face que alguma regra usa.
      // O pedido acontece dentro do registro, então a origem dele é medida abaixo.
      await page.evaluate(async () => {
        await Promise.all([
          document.fonts.load('24px "Material Symbols Outlined"'),
          document.fonts.load('400 16px "Plus Jakarta Sans"'),
          document.fonts.load('600 16px "Noto Serif"'),
          document.fonts.load('500 16px "IBM Plex Mono"'),
        ])
        await document.fonts.ready
      })
    })

    const deFora = pedidos.filter(
      (pedido) =>
        pedido.url.includes("fonts.googleapis") ||
        pedido.url.includes("gstatic") ||
        pedido.url.includes("fonts.cdnfonts") ||
        pedido.url.includes("use.typekit"),
    )
    expect(deFora).toEqual([])

    const deFonte = pedidos.filter((pedido) => pedido.tipo === "font")
    expect(deFonte.length).toBeGreaterThan(0)
    for (const pedido of deFonte) {
      expect(pedido.url.startsWith(`${origemLocal(page)}/app/fonts/`), pedido.url).toBe(true)
    }
    for (const resposta of respostas) {
      expect(resposta.status, resposta.url).toBe(200)
    }

    const carregadas = await page.evaluate(() => ({
      simbolos: document.fonts.check('24px "Material Symbols Outlined"'),
      sans: document.fonts.check('400 16px "Plus Jakarta Sans"'),
      serif: document.fonts.check('600 16px "Noto Serif"'),
      mono: document.fonts.check('500 16px "IBM Plex Mono"'),
    }))
    expect(carregadas).toEqual({ simbolos: true, sans: true, serif: true, mono: true })
  })

  test("a fonte de símbolos é a mesma do protótipo, servida pelo app", async ({ page }) => {
    const resposta = await page.request.get("/app/fonts/material-symbols-outlined.woff2")
    expect(resposta.status()).toBe(200)
    expect(resposta.headers()["content-type"] ?? "").toContain("font")
    const corpo = await resposta.body()
    // O arquivo do protótipo tem 52.772 bytes; o app serve os mesmos bytes.
    expect(corpo.length).toBe(52772)
    expect(corpo.subarray(0, 4).toString("ascii")).toBe("wOF2")
  })

  test("as famílias de texto são servidas pelo app", async ({ page }) => {
    for (const arquivo of ["plus-jakarta-sans", "noto-serif", "ibm-plex-mono"]) {
      const resposta = await page.request.get(`/app/fonts/${arquivo}.woff2`)
      expect(resposta.status(), arquivo).toBe(200)
      expect((await resposta.body()).subarray(0, 4).toString("ascii"), arquivo).toBe("wOF2")
    }
    const serif = await page.request.get("/app/fonts/noto-serif.woff2")
    expect((await serif.body()).length).toBe(15312)
  })

  // Pele Paper-Cut V5.5 (Lote 3): o texto é Plus Jakarta Sans e o título de tela, Noto Serif.
  test("o texto usa a Plus Jakarta Sans e o título, a Noto Serif", async ({ page }) => {
    // A porta da entrada tem título de tela (as peças guardam o h1 sem serifa).
    await page.route(/\/api\/app\/entry\/progress(?:\?|$)/, (rota) =>
      rota.fulfill({ status: 401, json: { erro: "sem-sessao" } }),
    )
    await page.goto("/app/entrar")
    await expect(page.locator("h1")).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const familias = await page.evaluate(() => {
      const h1 = document.querySelector("h1")
      if (!h1) throw new Error("sem h1")
      return {
        corpo: getComputedStyle(document.body).fontFamily,
        titulo: getComputedStyle(h1).fontFamily,
      }
    })
    expect(familias.corpo).toContain("Plus Jakarta Sans")
    expect(familias.titulo).toContain("Noto Serif")
  })
})
