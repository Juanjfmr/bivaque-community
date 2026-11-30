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
  // Detalhe de pergunta (`/app/pergunta/:id`): qualquer id, exceto a lista de salvas.
  await page.route(/\/api\/app\/perguntas\/(?!salvas(?:\?|$))[^/?]+(?:\?|$)/, (rota) =>
    rota.fulfill({
      json: {
        pergunta: {
          id: "pergunta-v1-0",
          titulo: PERGUNTAS_DA_COMUNIDADE[0]?.titulo ?? "Pergunta de teste",
          corpo: "",
          categoria: "",
          criadaEm: "2026-11-01T12:00:00.000Z",
          editada: false,
          resolvida: false,
          resolvidaPorResposta: null,
          propria: false,
          autor: "Pessoa de teste",
          autorId: "pessoa-de-teste",
          cidade: "Manaus",
          grupo: null,
          salva: false,
        },
        respostas: [],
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

/** Sub-aba do Mercado (Desapegos ou Imóveis), pelo mesmo caminho do handler da tela. */
async function irPelaSubAbaDoMercado(page: Page, aba: "desapegos" | "imoveis"): Promise<void> {
  await page.locator(`[data-subabas="mercado"] [data-subaba="${aba}"]`).dispatchEvent("click")
  await expect(page.locator("#conteudo")).toBeVisible()
  await expect(page.locator("h1[data-titulo-da-tela]")).toBeVisible()
}

const SELETOR_DO_DETALHE: Record<Raiz, string> = {
  inicio: '[data-acao="abrir-anuncio"]',
  comunidade: '[data-linha="pergunta"]',
  mercado: '[data-acao="abrir-anuncio"]',
}

/**
 * Rola a lista até o primeiro cartão de detalhe ficar no meio da tela e devolve a
 * posição resultante. Os cartões de Início começam bem abaixo do topo, por isso a
 * posição não é fixa: ela é a que a pessoa teria ao tocar num cartão.
 */
async function rolarAteODetalhe(page: Page, raiz: Raiz): Promise<number> {
  await posicaoAlvo(page)
  await page
    .locator(SELETOR_DO_DETALHE[raiz])
    .first()
    .evaluate((el) => el.scrollIntoView({ block: "center" }))
  await page.waitForTimeout(250)
  const posicao = await rolagem(page)
  expect(posicao, "a raiz precisa rolar até o detalhe para medir a volta").toBeGreaterThan(0)
  return posicao
}

/**
 * Abre um detalhe que cruza a área visível, sem rolar a página para alcançá-lo (um
 * clique que rola mudaria a posição que o teste quer medir). O disparo do evento
 * não exige o cartão inteiro na tela: faixas em carrossel ficam parcialmente fora.
 */
async function abrirDetalheVisivel(page: Page, raiz: Raiz): Promise<void> {
  const seletor = SELETOR_DO_DETALHE[raiz]
  const { altura, caixas } = await page.$$eval(seletor, (elementos) => ({
    altura: window.innerHeight,
    caixas: elementos.map((el) => {
      const caixa = el.getBoundingClientRect()
      return { top: Math.round(caixa.top), bottom: Math.round(caixa.bottom) }
    }),
  }))
  const indice = caixas.findIndex((caixa) => caixa.bottom > 0 && caixa.top < altura)
  expect(
    indice,
    `precisa haver um item visível para abrir o detalhe (${caixas.length} itens: ${JSON.stringify(caixas.slice(0, 6))})`,
  ).toBeGreaterThanOrEqual(0)
  await page.locator(seletor).nth(indice).dispatchEvent("click")
}

/** A seta de voltar do app (a da barra do topo visível no tamanho atual). */
async function voltarPelaSeta(page: Page): Promise<void> {
  await page.locator('[data-acao="voltar"]:visible').first().click()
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

test.describe("base PWA: rolagem por lista (Mercado)", () => {
  test("Imóveis rolado não vaza para Desapegos: a volta pela aba abre Desapegos no topo", async ({
    page,
  }) => {
    await preparar(page)
    await abrirRaiz(page, "mercado")
    await irPelaSubAbaDoMercado(page, "imoveis")
    const alvo = await posicaoAlvo(page)
    await rolarPara(page, alvo)

    await irPelaAba(page, "inicio")
    await irPelaAba(page, "mercado")
    await expect(page).not.toHaveURL(/aba=imoveis/)
    await expect.poll(() => rolagem(page)).toBeLessThanOrEqual(2)
  })

  test("voltar a Imóveis pela sub-aba devolve a posição de Imóveis (positivo)", async ({
    page,
  }) => {
    await preparar(page)
    await abrirRaiz(page, "mercado")
    await irPelaSubAbaDoMercado(page, "imoveis")
    const alvo = await posicaoAlvo(page)
    await rolarPara(page, alvo)

    await irPelaSubAbaDoMercado(page, "desapegos")
    await expect.poll(() => rolagem(page)).toBeLessThanOrEqual(2)
    await irPelaSubAbaDoMercado(page, "imoveis")
    await expect.poll(() => rolagem(page)).toBeGreaterThanOrEqual(alvo - 2)
    expect(Math.abs((await rolagem(page)) - alvo)).toBeLessThanOrEqual(2)
  })
})

test.describe("base PWA: voltar de um detalhe devolve a rolagem da raiz", () => {
  for (const raiz of RAIZES) {
    test(`${raiz}: voltar pela seta do app devolve a posição da lista`, async ({ page }) => {
      await preparar(page)
      await abrirRaiz(page, raiz)
      const alvo = await rolarAteODetalhe(page, raiz)
      await abrirDetalheVisivel(page, raiz)
      await expect(page).toHaveURL(/\/app\/(anuncio|pergunta)\//)
      await voltarPelaSeta(page)
      await esperarRaiz(page, raiz)
      await expect.poll(() => rolagem(page)).toBeGreaterThanOrEqual(alvo - 2)
      expect(Math.abs((await rolagem(page)) - alvo)).toBeLessThanOrEqual(2)
    })

    test(`${raiz}: voltar pelo navegador devolve a posição da lista`, async ({ page }) => {
      await preparar(page)
      await abrirRaiz(page, raiz)
      const alvo = await rolarAteODetalhe(page, raiz)
      await abrirDetalheVisivel(page, raiz)
      await expect(page).toHaveURL(/\/app\/(anuncio|pergunta)\//)
      await page.goBack()
      await esperarRaiz(page, raiz)
      await expect.poll(() => rolagem(page)).toBeGreaterThanOrEqual(alvo - 2)
      expect(Math.abs((await rolagem(page)) - alvo)).toBeLessThanOrEqual(2)
    })
  }

  test("detalhe aberto por link direto: a seta do app leva ao pai (Comunidade)", async ({
    page,
  }) => {
    await preparar(page)
    await page.goto("/app/pergunta/pergunta-v1-0")
    await expect(page.locator("#conteudo")).toBeVisible()
    await voltarPelaSeta(page)
    await esperarRaiz(page, "comunidade")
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
