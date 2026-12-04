import { mkdirSync } from "node:fs"
import { join } from "node:path"
import type { CDPSession, Locator, Page, TestInfo } from "@playwright/test"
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
 * Índice do primeiro detalhe que cruza a área visível (-1 quando nenhum cruza).
 * Cruzar basta: o disparo do evento não exige o cartão inteiro na tela.
 */
async function indiceDoDetalheVisivel(
  page: Page,
  raiz: Raiz,
): Promise<{
  indice: number
  total: number
  caixas: ReadonlyArray<{ top: number; bottom: number }>
}> {
  const { altura, caixas } = await page.$$eval(SELETOR_DO_DETALHE[raiz], (elementos) => ({
    altura: window.innerHeight,
    caixas: elementos.map((el) => {
      const caixa = el.getBoundingClientRect()
      return { top: Math.round(caixa.top), bottom: Math.round(caixa.bottom) }
    }),
  }))
  const indice = caixas.findIndex((caixa) => caixa.bottom > 0 && caixa.top < altura)
  return { indice, total: caixas.length, caixas }
}

/**
 * Rola a lista até um detalhe ficar à vista e devolve a posição resultante. Primeiro
 * tenta a rolagem padrão (a mesma das outras medições); se nenhum detalhe cruzar a
 * tela ali (Início começa bem abaixo do topo), centraliza o primeiro cartão.
 */
async function rolarAteODetalhe(page: Page, raiz: Raiz): Promise<number> {
  const alvo = await posicaoAlvo(page)
  await rolarPara(page, alvo)
  if ((await indiceDoDetalheVisivel(page, raiz)).indice < 0) {
    await page
      .locator(SELETOR_DO_DETALHE[raiz])
      .first()
      .evaluate((el) => el.scrollIntoView({ block: "center" }))
    await page.waitForTimeout(250)
  }
  const posicao = await rolagem(page)
  expect(posicao, "a raiz precisa rolar até o detalhe para medir a volta").toBeGreaterThan(0)
  return posicao
}

/**
 * Abre um detalhe que cruza a área visível, sem rolar a página para alcançá-lo (um
 * clique que rola mudaria a posição que o teste quer medir).
 */
async function abrirDetalheVisivel(page: Page, raiz: Raiz): Promise<void> {
  const { indice, total, caixas } = await indiceDoDetalheVisivel(page, raiz)
  expect(
    indice,
    `precisa haver um item visível para abrir o detalhe (${total} itens: ${JSON.stringify(caixas.slice(0, 6))})`,
  ).toBeGreaterThanOrEqual(0)
  await page.locator(SELETOR_DO_DETALHE[raiz]).nth(indice).dispatchEvent("click")
}

/** A seta de voltar do app (a da barra do topo visível no tamanho atual). */
async function voltarPelaSeta(page: Page): Promise<void> {
  await page.locator('[data-acao="voltar"]:visible').first().click()
}

type Ponto = { readonly x: number; readonly y: number }

type Caixa = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** A caixa arredondada como [x, y, largura, altura], ou null quando não há caixa. */
function retangulo(caixa: Caixa | null): number[] | null {
  if (caixa === null) return null
  return [
    Math.round(caixa.x),
    Math.round(caixa.y),
    Math.round(caixa.width),
    Math.round(caixa.height),
  ]
}

/**
 * Um gesto de toque de verdade: o dedo toca em `inicio`, desliza `deslocamento` em
 * passos e levanta. `Input.synthesizeScrollGesture` com toque não rolou nada neste
 * headless (mouse e wheel rolam); a sequência de eventos de toque rola.
 */
async function gestoDeToque(
  page: Page,
  cdp: CDPSession,
  inicio: Ponto,
  deslocamento: Ponto,
): Promise<void> {
  const passos = 12
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: inicio.x, y: inicio.y }],
  })
  for (let i = 1; i <= passos; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        {
          x: inicio.x + (deslocamento.x * i) / passos,
          y: inicio.y + (deslocamento.y * i) / passos,
        },
      ],
    })
    await page.waitForTimeout(16)
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
}

async function rolagem(page: Page): Promise<number> {
  return page.locator("#conteudo").evaluate((el) => el.scrollTop)
}

/**
 * Espera a rolagem parar: depois de um gesto de toque a página segue por inércia
 * (fling) até a velocidade cair. Medir antes disso mede o meio do movimento que o
 * próprio gesto começou, e não a posição depois do gesto.
 */
async function esperarRolagemParar(page: Page): Promise<void> {
  let ultima = await rolagem(page)
  let parada = Date.now()
  await expect
    .poll(
      async () => {
        const atual = await rolagem(page)
        if (atual !== ultima) {
          ultima = atual
          parada = Date.now()
        }
        return Date.now() - parada
      },
      { timeout: 5_000, intervals: [50] },
    )
    .toBeGreaterThanOrEqual(300)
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
      // A regra vale abaixo de 1024 px, onde o campo é tocado (o zoom do iOS é desse caso).
      test.skip((page.viewportSize()?.width ?? 0) >= 1024, "regra de 16 px só abaixo de 1024 px")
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

  test("entrada revisitada no topo fica no topo, mesmo com posição guardada na sessão", async ({
    page,
  }) => {
    await preparar(page)
    // A: Início no topo. B: outra entrada de Início, rolada (grava a posição da sessão).
    await abrirRaiz(page, "inicio")
    await irPelaAba(page, "mercado")
    await irPelaAba(page, "inicio")
    const alvo = await posicaoAlvo(page)
    await rolarPara(page, alvo)
    await expect.poll(() => rolagem(page)).toBeGreaterThanOrEqual(alvo - 2)

    // Voltar até A: a revisita (Voltar) não recebe a posição da sessão e fica no topo.
    await page.goBack()
    await esperarRaiz(page, "mercado")
    await page.goBack()
    await esperarRaiz(page, "inicio")
    await expect.poll(() => rolagem(page)).toBeLessThanOrEqual(2)
  })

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

test.describe("base PWA: carrossel com gesto de toque", () => {
  test("gesto vertical rola a página e o horizontal rola o carrossel", async ({ page }) => {
    await preparar(page)
    await abrirRaiz(page, "inicio")
    // O carrossel só existe abaixo de 720 px: nos tamanhos maiores a grade é outra.
    test.skip((page.viewportSize()?.width ?? 0) >= 720, "carrossel só abaixo de 720 px")

    const carrossel = page.locator('[data-grade="carrossel-mobile"]').first()
    await carrossel.scrollIntoViewIfNeeded()
    await page.waitForTimeout(200)
    const caixa = await carrossel.boundingBox()
    if (caixa === null) throw new Error("o carrossel precisa estar na tela para o gesto")
    const x = caixa.x + caixa.width / 2
    const y = caixa.y + caixa.height / 2

    const cdp = await page.context().newCDPSession(page)
    const paginaAntes = await rolagem(page)
    const carrosselAntes = await carrossel.evaluate((el) => el.scrollLeft)
    await gestoDeToque(page, cdp, { x, y }, { x: 0, y: -300 })
    await expect.poll(async () => Math.abs((await rolagem(page)) - paginaAntes)).toBeGreaterThan(40)
    await esperarRolagemParar(page)
    // O gesto vertical não move o carrossel no eixo horizontal.
    expect(await carrossel.evaluate((el) => el.scrollLeft)).toBe(carrosselAntes)

    // O carrossel subiu com a página: volta ao centro da tela antes do toque horizontal.
    await carrossel.evaluate((el) => el.scrollIntoView({ block: "center" }))
    await page.waitForTimeout(200)
    await esperarRolagemParar(page)
    const paginaDepois = await rolagem(page)
    const agora = await carrossel.boundingBox()
    if (agora === null) throw new Error("o carrossel saiu da tela antes do gesto horizontal")
    await gestoDeToque(
      page,
      cdp,
      { x: agora.x + agora.width / 2, y: agora.y + agora.height / 2 },
      { x: -240, y: 0 },
    )
    await expect
      .poll(async () =>
        Math.abs((await carrossel.evaluate((el) => el.scrollLeft)) - carrosselAntes),
      )
      .toBeGreaterThan(40)
    // O gesto horizontal não rola a página (depois que a rolagem parou, para medir o que sobrou).
    await esperarRolagemParar(page)
    expect(Math.abs((await rolagem(page)) - paginaDepois)).toBeLessThanOrEqual(2)
  })
})

/** Negócio que aceita pedido: o formulário de orçamento abre só para ele. */
async function stubNegocioQuePedePedido(page: Page): Promise<void> {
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
          // COLD-001: campos exigidos pelo parser da ficha.
          reivindicado: true,
          indicacoes: 0,
          salvo: false,
          instagram: null,
          linkExterno: null,
          telefone: null,
          telefoneSecundario: null,
          podePedir: true,
          servicos: [],
          horario: null,
          bairros: [],
        },
      },
    }),
  )
}

test.describe("base PWA: formulário longo e paisagem", () => {
  test("Pedir orçamento: tela cheia abaixo de 640 px e folha acima", async ({ page }) => {
    await preparar(page)
    await stubNegocioQuePedePedido(page)
    await page.goto("/app/pedidos/novo?destino=n-1")
    const folha = page.locator('[data-sobreposicao="contato-interesse"]')
    await expect(folha).toBeVisible()
    const janela = page.viewportSize()
    const largura = janela?.width ?? 0
    const altura = janela?.height ?? 0

    // A folha sobe com animação: a medida só vale depois que a caixa assenta.
    if (largura < 640) {
      await expect(folha).toHaveAttribute("data-formulario", "sim")
      await expect
        .poll(async () => retangulo(await folha.boundingBox()))
        .toEqual([0, 0, largura, altura])
    } else {
      // Acima de 640 px o formulário segue como folha: não cobre a tela inteira.
      await expect.poll(async () => (await folha.boundingBox())?.y ?? 0).toBeGreaterThan(0)
      const caixa = await folha.boundingBox()
      if (caixa === null) throw new Error("a folha precisa estar na tela para medir")
      expect(caixa.width).toBeLessThan(largura)
    }
  })

  test("paisagem: a página mantém 16 px nas laterais (no navegador a safe area vale zero)", async ({
    page,
  }) => {
    // Celular na horizontal: a largura de um aparelho deitado, dentro da faixa de campos.
    await page.setViewportSize({ width: 844, height: 390 })
    await preparar(page)
    await abrirRaiz(page, "inicio")
    const laterais = await page.locator("#conteudo").evaluate((el) => {
      const estilo = getComputedStyle(el)
      return {
        esquerda: Number.parseFloat(estilo.paddingLeft),
        direita: Number.parseFloat(estilo.paddingRight),
      }
    })
    expect(laterais).toEqual({ esquerda: 16, direita: 16 })
  })
})

/**
 * Quantos elementos dentro da caixa rolam por conta própria (além dela). Abaixo de
 * 640 px a folha em tela cheia é o único scroller: a conta tem de dar zero.
 */
async function scrollersAninhados(caixa: Locator): Promise<number> {
  return caixa.evaluate((raiz) => {
    let total = 0
    for (const el of Array.from(raiz.querySelectorAll<HTMLElement>("*"))) {
      const rolagem = getComputedStyle(el).overflowY
      if ((rolagem === "auto" || rolagem === "scroll") && el.scrollHeight > el.clientHeight) {
        total += 1
      }
    }
    return total
  })
}

/** Confere a folha ou diálogo: tela cheia abaixo de 640 px, folha acima. */
async function conferirFormularioLongo(page: Page, caixa: Locator): Promise<void> {
  const largura = page.viewportSize()?.width ?? 0
  const altura = page.viewportSize()?.height ?? 0
  await expect(caixa).toBeVisible()
  // A caixa sobe com animação: a medida só vale depois que assenta.
  if (largura < 640) {
    await expect(caixa).toHaveAttribute("data-formulario", "sim")
    await expect
      .poll(async () => retangulo(await caixa.boundingBox()))
      .toEqual([0, 0, largura, altura])
    expect(await scrollersAninhados(caixa), "só a folha pode rolar").toBe(0)
    // Quando o formulário passa da altura da tela, a própria tela cheia rola o
    // conteúdo, uma vez só. Quando cabe, não há o que rolar e a conta não se aplica.
    const transborda = await caixa.evaluate((el) => el.scrollHeight > el.clientHeight)
    if (transborda) {
      const posicao = await caixa.evaluate((el) => {
        el.scrollTop = 200
        return el.scrollTop
      })
      expect(posicao, "a tela cheia precisa rolar o formulário").toBeGreaterThan(0)
    }
  } else {
    await expect.poll(async () => (await caixa.boundingBox())?.y ?? 0).toBeGreaterThan(0)
    const medida = await caixa.boundingBox()
    if (medida === null) throw new Error("a caixa precisa estar na tela para medir")
    expect(medida.width).toBeLessThan(largura)
  }
}

test.describe("base PWA: tela cheia com um só scroller", () => {
  test("Criar (Desapego): a folha cobre a tela abaixo de 640 px e rola sozinha", async ({
    page,
  }) => {
    await preparar(page)
    await abrirRaiz(page, "inicio")
    await page.locator('[data-nav="principal"] [data-acao="criar"]').click()
    const folha = page.locator('[data-sobreposicao="menu-criar"]')
    await folha.locator('[data-escolha="create-item"]').click()
    await expect(folha.locator('[data-criar-etapa="formulario"]')).toBeVisible()
    await conferirFormularioLongo(page, folha)
  })

  test("Pedir uma indicação: o diálogo cobre a tela abaixo de 640 px e rola sozinho", async ({
    page,
  }) => {
    await preparar(page)
    await abrirRaiz(page, "comunidade")
    await page.locator('[data-acao="perguntar"]').first().click()
    const dialogo = page.locator('[data-fluxo="perguntar"]')
    await expect(dialogo).toBeVisible()
    await conferirFormularioLongo(page, dialogo)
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
      await stubNegocioQuePedePedido(page)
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
