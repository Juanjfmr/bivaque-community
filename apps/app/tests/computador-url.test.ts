import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router"
import { afterEach, describe, expect, it, vi } from "vitest"
import { rotaPeloCaminho } from "@/lib/navegacao/rotas"
import {
  type FiltrosDosDesapegos,
  lerFiltrosDosDesapegosDaOrigem,
} from "@/src/desapegos/filtros-url"
import {
  abrirAnuncio,
  irParaFiltrosDosDesapegos,
  LISTA_DE_DESAPEGOS,
  voltarDaTela as voltarDoAnuncio,
} from "@/src/desapegos/navegacao"
import { lerFiltrosDaOrigem } from "@/src/perguntas/filtros"
import { abrirPergunta, voltarDaTela as voltarDaPergunta } from "@/src/perguntas/navegacao"

function criarRouter(inicial: readonly string[]) {
  vi.stubGlobal("window", {})
  const raiz = createRootRoute({ component: () => null })
  const comunidade = createRoute({
    getParentRoute: () => raiz,
    path: "/comunidade",
    component: () => null,
  })
  const pergunta = createRoute({
    getParentRoute: () => raiz,
    path: "/pergunta/$id",
    component: () => null,
  })
  const anuncio = createRoute({
    getParentRoute: () => raiz,
    path: "/anuncio/$id",
    component: () => null,
  })
  return createRouter({
    basepath: "/app",
    routeTree: raiz.addChildren([comunidade, pergunta, anuncio]),
    history: createMemoryHistory({ initialEntries: [...inicial] }),
    isServer: false,
  })
}

type RouterDeTeste = ReturnType<typeof criarRouter>
const navegarDe = (router: RouterDeTeste) => (opcoes: never) => router.navigate(opcoes)
const estadoDe = (router: RouterDeTeste) =>
  router.state.location.state as { origem?: unknown; origemAtualizada?: unknown }

afterEach(() => vi.unstubAllGlobals())

describe("URL manda na lista e no detalhe", () => {
  it("abrir uma pergunta muda o endereço e Voltar devolve a lista com o filtro", async () => {
    const router = criarRouter(["/app/comunidade?filtro=minhas&q=x"])
    await router.load()
    await abrirPergunta({
      navegar: navegarDe(router) as never,
      id: "p1",
      origem: "/comunidade?filtro=minhas&q=x",
    })
    expect(router.state.location.pathname).toBe("/pergunta/p1")
    expect(estadoDe(router).origem).toBe("/comunidade?filtro=minhas&q=x")
    expect(lerFiltrosDaOrigem(estadoDe(router).origem)).toEqual({
      aba: "perguntas",
      filtro: "minhas",
      topico: "",
      q: "x",
    })
    const acao = await voltarDaPergunta(router as never, estadoDe(router).origem)
    if (acao === "historico") await router.load()
    expect(acao).toBe("historico")
    expect(router.state.location.pathname).toBe("/comunidade")
    expect(router.state.location.search).toMatchObject({ filtro: "minhas", q: "x" })
  })

  it("pela lista lateral, trocar de item substitui o endereço sem crescer o histórico", async () => {
    const router = criarRouter(["/app/pergunta/p1"])
    await router.load()
    const antes = router.history.length
    await abrirPergunta({
      navegar: navegarDe(router) as never,
      id: "p2",
      origem: "/comunidade?filtro=ajuda",
      substituir: true,
    })
    expect(router.state.location.pathname).toBe("/pergunta/p2")
    expect(router.history.length).toBe(antes)
  })

  it("link direto em pergunta abre com a lista padrão e Voltar vai para a Comunidade", async () => {
    const router = criarRouter(["/app/pergunta/p9"])
    await router.load()
    expect(router.state.location.pathname).toBe("/pergunta/p9")
    expect(rotaPeloCaminho("/pergunta/p9")?.nome).toBe("pergunta")
    expect(lerFiltrosDaOrigem(estadoDe(router).origem)).toEqual({
      aba: "perguntas",
      filtro: "ajuda",
      topico: "",
      q: "",
    })
    const acao = await voltarDaPergunta(router as never, estadoDe(router).origem)
    expect(acao).toBe("direto")
    expect(router.state.location.pathname).toBe("/comunidade")
  })

  it("link direto em anúncio abre com a lista lateral padrão e Voltar vai para os desapegos", async () => {
    const router = criarRouter(["/app/anuncio/a9"])
    await router.load()
    expect(router.state.location.pathname).toBe("/anuncio/a9")
    expect(rotaPeloCaminho("/anuncio/a9")?.nome).toBe("anuncio")
    expect(lerFiltrosDosDesapegosDaOrigem(estadoDe(router).origem).q).toBe("")
    expect(LISTA_DE_DESAPEGOS).toBe("/comunidade?aba=desapegos")
    const acao = await voltarDoAnuncio(router as never, estadoDe(router).origem, LISTA_DE_DESAPEGOS)
    expect(acao).toBe("direto")
    expect(router.state.location.pathname).toBe("/comunidade")
    expect(router.state.location.search).toMatchObject({ aba: "desapegos" })
  })

  it("filtro trocado na lista lateral fica na origem e outro anúncio usa replace", async () => {
    const router = criarRouter(["/app/anuncio/a1"])
    await router.load()
    await (router.navigate as (opcoes: unknown) => Promise<void>)({
      href: "/anuncio/a1",
      replace: true,
      state: () => ({ origem: "/comunidade?aba=desapegos" }),
    })
    expect(lerFiltrosDosDesapegosDaOrigem(estadoDe(router).origem).ordem).toBe("recent")
    const novos: FiltrosDosDesapegos = {
      q: "estante",
      categoria: "casa_moveis",
      condicoes: ["used"],
      somenteDoacao: false,
      bairro: "Centro",
      precoMinCents: 0,
      precoMaxCents: null,
      ordem: "price_asc",
    }
    await irParaFiltrosDosDesapegos({
      navegar: navegarDe(router) as never,
      aoLado: true,
      caminho: router.state.location.pathname,
      novos,
    })
    expect(router.state.location.pathname).toBe("/anuncio/a1")
    expect(estadoDe(router).origemAtualizada).toBe(true)
    expect(lerFiltrosDosDesapegosDaOrigem(estadoDe(router).origem)).toEqual(novos)
    const antes = router.history.length
    await abrirAnuncio({
      navegar: navegarDe(router) as never,
      id: "a2",
      origem: estadoDe(router).origem as string,
      substituir: true,
    })
    expect(router.state.location.pathname).toBe("/anuncio/a2")
    expect(router.history.length).toBe(antes)
    const acao = await voltarDoAnuncio(
      router as never,
      estadoDe(router).origem,
      LISTA_DE_DESAPEGOS,
      true,
    )
    if (acao === "historico") await router.load()
    expect(acao).toBe("direto")
    expect(router.state.location.pathname).toBe("/comunidade")
    expect(router.state.location.search).toMatchObject({
      aba: "desapegos",
      q: "estante",
      categoria: "casa_moveis",
      bairro: "Centro",
      ordem: "price_asc",
    })
  })
})
