import { mkdirSync } from "node:fs"
import { join } from "node:path"
import type { Page, TestInfo } from "@playwright/test"
import { expect, test } from "@playwright/test"
import { simularInicio } from "./inicio-ajuda"
import { aplicarStubMercado } from "./stub-mercado"

// V1-001 (base PWA): o que só o navegador prova. Fonte computada dos campos, backdrop
// computado, viewport com recorte, movimento reduzido e a rolagem de cada raiz voltando
// ao reabrir na mesma sessão (pela aba) e ao voltar do navegador. A leitura do código
// fica em `tests/base-pwa.test.ts`.

const RAIZES = ["inicio", "comunidade", "mercado"] as const
type Raiz = (typeof RAIZES)[number]

const PERGUNTAS_DA_COMUNIDADE = Array.from({ length: 14 }, (_, indice) => ({
  id: `pergunta-v1-${indice}`,
  titulo: `Pergunta de teste número ${indice + 1} para a rolagem da Comunidade`,
  categoria: "",
  criadaEm: "2026-11-01T12:00:00.000Z",
  autor: "Pessoa de teste",
  autorId: "pessoa-de-teste",
  propria: false,
  resolvida: false,
  respostas: 0,
  grupo: null,
}))

async function preparar(page: Page): Promise<void> {
  await simularInicio(page)
  aplicarStubMercado(page)
  await page.route(/\/api\/app\/perguntas(?:\?|$)/, (rota) =>
    rota.fulfill({
      json: {
        cidade: "Manaus",
        perguntas: PERGUNTAS_DA_COMUNIDADE,
        proximo: null,
        resolvidas: 0,
      },
    }),
  )
}

async function esperarRaiz(page: Page, raiz: Raiz): Promise<void> {
  await expect(page).toHaveURL(new RegExp(`/app/${raiz}(\\?.*)?$`))
  await expect(page.locator("#conteudo")).toBeVisible()
  await expect(page.locator("h1[data-titulo-da-tela]")).toBeVisible()
}

async function abrirRaiz(page: Page, raiz: Raiz): Promise<void> {
  await page.goto(`/app/${raiz}`)
  await esperarRaiz(page, raiz)
}

/**
 * Troca de raiz pela aba da navegação, em entrada nova. Depois de rolar para baixo a
 * navegação se minimiza (`pointer-events: none`), então o clique de ponteiro não a
 * alcança: o evento vai direto à aba, que é o mesmo caminho do handler da tela.
 */
async function irPelaAba(page: Page, raiz: Raiz): Promise<void> {
  await page.locator(`[data-nav="principal"] [data-aba="${raiz}"]`).dispatchEvent("click")
  await esperarRaiz(page, raiz)
}

async function rolagem(page: Page): Promise<number> {
  return page.locator("#conteudo").evaluate((el) => el.scrollTop)
}

async function alturaRolavel(page: Page): Promise<number> {
  return page.locator("#conteudo").evaluate((el) => Math.max(0, el.scrollHeight - el.clientHeight))
}

/** Rola o conteúdo e espera o evento de rolagem gravar a posição na sessão. */
async function rolarPara(page: Page, posicao: number): Promise<void> {
  await page.locator("#conteudo").evaluate((el, y) => {
    el.scrollTop = y
  }, posicao)
  await page.waitForTimeout(250)
}

async function posicaoAlvo(page: Page): Promise<number> {
  // Os dados de teste cabem inteiros em telas altas (Mercado a 1440 px): a raiz só
  // mede a volta se tiver o que rolar. Reduz a altura, sem tocar na largura.
  if ((await alturaRolavel(page)) === 0) {
    const largura = page.viewportSize()?.width ?? 1024
    await page.setViewportSize({ width: largura, height: 480 })
    await page.waitForTimeout(200)
  }
  const total = await alturaRolavel(page)
  const alvo = Math.floor(Math.min(300, total * 0.6))
  expect(alvo, "a raiz precisa de conteúdo rolável para medir a volta").toBeGreaterThan(0)
  return alvo
}

test.describe("base PWA: fonte, backdrop e viewport", () => {
  for (const raiz of RAIZES) {
    test(`${raiz}: todo campo de texto tem fonte de 16 px ou mais`, async ({ page }) => {
      await preparar(page)
      await abrirRaiz(page, raiz)
      const campos = await page.$$eval(
        'input:not([type="hidden"]), select, textarea',
        (elementos) =>
          elementos.map((el) => ({
            marca: `${el.tagName.toLowerCase()} ${el.id || el.getAttribute("name") || el.getAttribute("aria-label") || ""}`,
            tamanho: Number.parseFloat(getComputedStyle(el).fontSize),
          })),
      )
      const pequenos = campos.filter((campo) => campo.tamanho < 16)
      expect(pequenos, JSON.stringify(pequenos)).toEqual([])
    })
  }

  test("nenhum elemento da tela aplica backdrop-filter", async ({ page }) => {
    await preparar(page)
    await abrirRaiz(page, "inicio")
    const comFiltro = await page.evaluate(() =>
      Array.from(document.querySelectorAll("*"))
        .filter((el) => {
          const estilo = getComputedStyle(el)
          const filtro = estilo.backdropFilter || estilo.getPropertyValue("-webkit-backdrop-filter")
          return filtro !== "" && filtro !== "none"
        })
        .map(
          (el) => `${el.tagName.toLowerCase()}.${String(el.getAttribute("class")).slice(0, 60)}`,
        ),
    )
    expect(comFiltro).toEqual([])
  })

  test("o viewport aceita o recorte do aparelho (viewport-fit=cover)", async ({ page }) => {
    await preparar(page)
    await abrirRaiz(page, "inicio")
    const conteudo = await page.locator('meta[name="viewport"]').getAttribute("content")
    expect(conteudo).toContain("viewport-fit=cover")
  })
})

test.describe("base PWA: movimento reduzido", () => {
  test("com prefers-reduced-motion, a navegação não faz transição", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await preparar(page)
    await abrirRaiz(page, "inicio")
    const navegacao = page.locator('[data-nav="principal"]')
    await expect(navegacao).toBeVisible()
    const duracoes = await navegacao.evaluate((el) => getComputedStyle(el).transitionDuration)
    expect(duracoes.split(",").every((d) => d.trim() === "0s")).toBe(true)
  })
})

test.describe("base PWA: rolagem das raízes na sessão", () => {
  for (const raiz of RAIZES) {
    test(`${raiz}: voltar pela aba devolve a posição guardada na sessão`, async ({ page }) => {
      await preparar(page)
      await abrirRaiz(page, raiz)
      const alvo = await posicaoAlvo(page)
      await rolarPara(page, alvo)

      // Outra raiz, em entrada nova: não herda a posição de `raiz` (sem vazamento).
      const outra = raiz === "mercado" ? "inicio" : "mercado"
      await irPelaAba(page, outra)
      await expect.poll(() => rolagem(page)).toBeLessThanOrEqual(2)

      await irPelaAba(page, raiz)
      await expect.poll(() => rolagem(page)).toBeGreaterThanOrEqual(alvo - 2)
      expect(Math.abs((await rolagem(page)) - alvo)).toBeLessThanOrEqual(2)
    })
  }

  test("voltar do navegador devolve a rolagem de Início", async ({ page }) => {
    await preparar(page)
    await abrirRaiz(page, "inicio")
    const alvo = await posicaoAlvo(page)
    await rolarPara(page, alvo)

    await irPelaAba(page, "mercado")
    await page.goBack()
    await esperarRaiz(page, "inicio")
    await expect.poll(() => rolagem(page)).toBeGreaterThanOrEqual(alvo - 2)
    expect(Math.abs((await rolagem(page)) - alvo)).toBeLessThanOrEqual(2)
  })
})

// Capturas de evidência (V1-001): só nos três tamanhos de referência, em claro e no
// escuro dormente (o launch é claro-only; o escuro entra pelo `data-tema`). Saem em
// `.visual/v1-001/` na raiz do repositório (ignorada pelo git).
const TAMANHOS_DE_REFERENCIA = ["mobile-375", "tablet-768", "desktop-1440"]
const PASTA_DA_EVIDENCIA = join(process.cwd(), "..", "..", ".visual", "v1-001")

test.describe("base PWA: capturas 375/768/1440 em claro e escuro", () => {
  for (const tema of ["claro", "escuro"] as const) {
    for (const raiz of RAIZES) {
      test(`captura ${raiz} em ${tema}`, async ({ page }, info: TestInfo) => {
        test.skip(
          !TAMANHOS_DE_REFERENCIA.includes(info.project.name),
          "captura só nos tamanhos de referência",
        )
        mkdirSync(PASTA_DA_EVIDENCIA, { recursive: true })
        await preparar(page)
        await abrirRaiz(page, raiz)
        if (tema === "escuro") {
          await page.evaluate(() => {
            document.documentElement.dataset["tema"] = "escuro"
          })
        }
        await page.waitForTimeout(300)
        const arquivo = join(PASTA_DA_EVIDENCIA, `${info.project.name}-${tema}-${raiz}.png`)
        await page.screenshot({ path: arquivo })
      })
    }
  }
})

test.describe("base PWA: captura de formulário 375/768/1440 em claro e escuro", () => {
  for (const tema of ["claro", "escuro"] as const) {
    test(`captura formulário Pedir orçamento em ${tema}`, async ({ page }, info: TestInfo) => {
      test.skip(
        !TAMANHOS_DE_REFERENCIA.includes(info.project.name),
        "captura só nos tamanhos de referência",
      )
      mkdirSync(PASTA_DA_EVIDENCIA, { recursive: true })
      await preparar(page)
      // O formulário carrega o negócio de destino pela API: um negócio que aceita pedido.
      await page.route(/\/api\/app\/negocios\/n-1(?:\?|$)/, (rota) =>
        rota.fulfill({
          json: {
            negocio: {
              id: "n-1",
              nome: "Oficina de teste",
              categoria: "servicos",
              categoriaNome: "Serviços",
              descricao: null,
              foto: null,
              fotoDescricao: null,
              cidade: "Manaus",
              podePedir: true,
              servicos: [],
            },
          },
        }),
      )
      await page.goto("/app/pedidos/novo?destino=n-1")
      await expect(page.locator("h1[data-titulo-da-tela]")).toBeVisible()
      if (tema === "escuro") {
        await page.evaluate(() => {
          document.documentElement.dataset["tema"] = "escuro"
        })
      }
      await page.waitForTimeout(300)
      const arquivo = join(PASTA_DA_EVIDENCIA, `${info.project.name}-${tema}-formulario.png`)
      await page.screenshot({ path: arquivo })
    })
  }
})
