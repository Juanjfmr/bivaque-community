import { QueryClient } from "@tanstack/react-query"
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router"
import { afterEach, describe, expect, it, vi } from "vitest"
import { chaveDaPergunta, chaveDasSalvas } from "@/src/perguntas/consulta"
import {
  FILTROS_DA_COMUNIDADE_PADRAO,
  lerFiltrosDaComunidade,
  lerFiltrosDaOrigem,
  urlDaComunidade,
} from "@/src/perguntas/filtros"
import {
  abrirPergunta,
  aposExcluirPergunta,
  aposPublicarPergunta,
  irParaFiltrosDaLista,
  irParaPerguntar,
  type Navegar,
  type Rotador,
  voltarDaTela,
} from "@/src/perguntas/navegacao"
import {
  chaveDaMemoriaDaLista,
  consumirLinhaDeOrigem,
  guardarLinhaDeOrigem,
  seletorDaLinha,
} from "@/src/perguntas/origem"

function criarRouter(inicial: readonly string[] = ["/app/comunidade"]) {
  vi.stubGlobal("window", {})
  const raiz = createRootRoute({ component: () => null })
  const comunidade = createRoute({
    getParentRoute: () => raiz,
    path: "/comunidade",
    component: () => null,
  })
  const perguntar = createRoute({
    getParentRoute: () => raiz,
    path: "/perguntar",
    component: () => null,
  })
  const pergunta = createRoute({
    getParentRoute: () => raiz,
    path: "/pergunta/$id",
    component: () => null,
  })
  return createRouter({
    basepath: "/app",
    routeTree: raiz.addChildren([comunidade, perguntar, pergunta]),
    history: createMemoryHistory({ initialEntries: [...inicial] }),
    isServer: false,
  })
}

type RouterDeTeste = ReturnType<typeof criarRouter>

function navegarDe(router: RouterDeTeste): Navegar {
  return (opcoes) => router.navigate(opcoes as never)
}

function origemDe(router: RouterDeTeste): unknown {
  return (router.state.location.state as { origem?: unknown }).origem
}

function buscaDe(router: RouterDeTeste): Readonly<Record<string, unknown>> {
  return router.state.location.search as Readonly<Record<string, unknown>>
}

async function voltar(router: RouterDeTeste, origem: unknown) {
  const acao = await voltarDaTela(router as unknown as Rotador, origem)
  if (acao === "historico") await router.load()
  return acao
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("lista lateral da pergunta", () => {
  it("lê os filtros de state.origem e trocá-los não sai da conversa", async () => {
    const router = criarRouter(["/app/pergunta/p1"])
    await router.load()
    await (router.navigate as (opcoes: unknown) => Promise<void>)({
      href: "/pergunta/p1",
      replace: true,
      state: () => ({ origem: "/comunidade?filtro=minhas&q=pediatra" }),
    })
    const filtros = lerFiltrosDaOrigem(origemDe(router))
    expect(filtros).toEqual({ aba: "perguntas", filtro: "minhas", topico: "", q: "pediatra" })

    await irParaFiltrosDaLista({
      navegar: navegarDe(router),
      aoLado: true,
      caminho: router.state.location.pathname,
      novos: { ...filtros, filtro: "resolvidas", topico: "", q: "clinica" },
    })
    expect(router.state.location.pathname).toBe("/pergunta/p1")
    const atualizados = lerFiltrosDaOrigem(origemDe(router))
    expect(atualizados).toEqual({
      aba: "perguntas",
      filtro: "resolvidas",
      topico: "",
      q: "clinica",
    })

    await abrirPergunta({
      navegar: navegarDe(router),
      id: "p2",
      origem: urlDaComunidade(atualizados),
    })
    expect(router.state.location.pathname).toBe("/pergunta/p2")
    expect(origemDe(router)).toBe("/comunidade?filtro=resolvidas&q=clinica")
  })

  it("a linha aberta é focada uma única vez ao voltar para a lista", () => {
    const escopo = "a".repeat(32)
    const filtros = { aba: "perguntas", filtro: "ajuda", topico: "", q: "pediatra" } as const
    const chave = chaveDaMemoriaDaLista(escopo, filtros)
    guardarLinhaDeOrigem(chave, "p1")
    expect(consumirLinhaDeOrigem(chave)).toBe("p1")
    expect(consumirLinhaDeOrigem(chave)).toBeNull()
    expect(seletorDaLinha("p1")).toBe('[data-pergunta="p1"] button')
  })

  it("abrir outra pergunta pela lateral usa replace", async () => {
    const router = criarRouter(["/app/pergunta/p1"])
    await router.load()
    const entradasAntes = router.history.length
    await abrirPergunta({
      navegar: navegarDe(router),
      id: "p2",
      origem: "/comunidade?filtro=minhas",
      substituir: true,
    })
    expect(router.state.location.pathname).toBe("/pergunta/p2")
    expect(router.history.length).toBe(entradasAntes)
    expect(origemDe(router)).toBe("/comunidade?filtro=minhas")
  })

  it("filtro mudado dentro da pergunta leva Voltar direto à origem atualizada", async () => {
    const router = criarRouter(["/app/comunidade?filtro=ajuda", "/app/pergunta/p1"])
    await router.load()
    await irParaFiltrosDaLista({
      navegar: navegarDe(router),
      aoLado: true,
      caminho: router.state.location.pathname,
      novos: { aba: "perguntas", filtro: "minhas", topico: "", q: "clinica" },
    })
    const estado = router.state.location.state as {
      origem?: string
      origemAtualizada?: boolean
    }
    expect(estado.origem).toBe("/comunidade?filtro=minhas&q=clinica")
    expect(estado.origemAtualizada).toBe(true)
    const acao = await voltarDaTela(
      router as unknown as Rotador,
      estado.origem,
      estado.origemAtualizada === true,
    )
    expect(acao).toBe("direto")
    expect(router.state.location.pathname).toBe("/comunidade")
    expect(lerFiltrosDaComunidade(buscaDe(router))).toEqual({
      aba: "perguntas",
      filtro: "minhas",
      topico: "",
      q: "clinica",
    })
  })

  it("origem ausente ou estranha não inventa filtro (negativo)", () => {
    expect(lerFiltrosDaOrigem(undefined)).toEqual(FILTROS_DA_COMUNIDADE_PADRAO)
    expect(lerFiltrosDaOrigem("https://exemplo.test/x")).toEqual(FILTROS_DA_COMUNIDADE_PADRAO)
    expect(lerFiltrosDaOrigem("/perguntar")).toEqual(FILTROS_DA_COMUNIDADE_PADRAO)
  })
})

describe("q sempre string no roteador real", () => {
  it("1e2, 42 e 1.0 voltam como o texto digitado, não como número", async () => {
    const router = criarRouter()
    await router.load()
    const navegar = navegarDe(router)
    for (const q of ["1e2", "42", "1.0"]) {
      await irParaFiltrosDaLista({
        navegar,
        aoLado: false,
        caminho: "/comunidade",
        novos: { aba: "perguntas", filtro: "minhas", topico: "", q },
      })
      expect(typeof buscaDe(router)["q"]).toBe("string")
      expect(lerFiltrosDaComunidade(buscaDe(router)).q).toBe(q)
    }
    expect(lerFiltrosDaComunidade("?q=1e2").q).toBe("1e2")
    const links = criarRouter(["/app/comunidade?q=1e2"])
    await links.load()
    expect(lerFiltrosDaComunidade(links.history.location.search).q).toBe("1e2")
  })
})

describe("Voltar da pergunta e de perguntar", () => {
  it("a cadeia lista filtrada, perguntar, parecida, Voltar, Voltar preserva os filtros", async () => {
    const router = criarRouter()
    await router.load()
    const navegar = navegarDe(router)
    const filtrada = { aba: "perguntas", filtro: "minhas", topico: "", q: "eletricista" } as const
    await irParaFiltrosDaLista({
      navegar,
      aoLado: false,
      caminho: "/comunidade",
      novos: filtrada,
    })
    await irParaPerguntar({ navegar, origem: urlDaComunidade(filtrada) })
    expect(router.state.location.pathname).toBe("/perguntar")
    expect(origemDe(router)).toBe("/comunidade?filtro=minhas&q=eletricista")

    await abrirPergunta({ navegar, id: "p9", origem: "/perguntar" })
    expect(router.state.location.pathname).toBe("/pergunta/p9")
    expect(origemDe(router)).toBe("/perguntar")

    expect(await voltar(router, origemDe(router))).toBe("historico")
    expect(router.state.location.pathname).toBe("/perguntar")
    expect(origemDe(router)).toBe("/comunidade?filtro=minhas&q=eletricista")

    expect(await voltar(router, origemDe(router))).toBe("historico")
    expect(router.state.location.pathname).toBe("/comunidade")
    expect(lerFiltrosDaComunidade(buscaDe(router))).toEqual(filtrada)
  })

  it("sem origem interna vai direto para a lista filtrada padrão", async () => {
    const daPergunta = criarRouter(["/app/pergunta/p1"])
    await daPergunta.load()
    expect(await voltar(daPergunta, undefined)).toBe("direto")
    expect(daPergunta.state.location.pathname).toBe("/comunidade")

    vi.unstubAllGlobals()
    const doFormulario = criarRouter(["/app/perguntar"])
    await doFormulario.load()
    expect(await voltar(doFormulario, "https://exemplo.test")).toBe("direto")
    expect(doFormulario.state.location.pathname).toBe("/comunidade")
  })

  it("excluir sai com replace e remove pergunta, lista e salvas do cache", async () => {
    const router = criarRouter(["/app/comunidade", "/app/pergunta/p1"])
    await router.load()
    const escopo = "a".repeat(32)
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDaPergunta(escopo, "p1"), { pergunta: { id: "p1" }, respostas: [] })
    cliente.setQueryData(["perguntas", escopo, "lista", "ajuda"], { pages: [] })
    cliente.setQueryData(chaveDasSalvas(escopo), ["p1"])
    const entradasAntes = router.history.length
    expect(router.state.location.pathname).toBe("/pergunta/p1")

    await aposExcluirPergunta({
      router: router as unknown as Rotador,
      cliente,
      escopo,
      perguntaId: "p1",
      origem: "/comunidade?filtro=minhas",
    })
    expect(router.state.location.pathname).toBe("/comunidade")
    expect(lerFiltrosDaComunidade(buscaDe(router)).filtro).toBe("minhas")
    expect(router.history.length).toBe(entradasAntes)
    expect(cliente.getQueryData(chaveDaPergunta(escopo, "p1"))).toBeUndefined()
    expect(cliente.getQueryData(["perguntas", escopo, "lista", "ajuda"])).toBeUndefined()
    expect(cliente.getQueryData(chaveDasSalvas(escopo))).toBeUndefined()
  })

  it("resposta de publicar que chega depois de sair não navega; na tela, usa replace", async () => {
    const router = criarRouter(["/app/perguntar"])
    await router.load()
    const navegar = navegarDe(router)
    expect(
      await aposPublicarPergunta({
        navegar,
        id: "p3",
        origem: "/comunidade?filtro=minhas",
        aindaNaTela: false,
      }),
    ).toBe("parado")
    expect(router.state.location.pathname).toBe("/perguntar")

    const entradasAntes = router.history.length
    expect(
      await aposPublicarPergunta({
        navegar,
        id: "p3",
        origem: "/comunidade?filtro=minhas",
        aindaNaTela: true,
      }),
    ).toBe("navegou")
    expect(router.state.location.pathname).toBe("/pergunta/p3")
    expect(origemDe(router)).toBe("/comunidade?filtro=minhas")
    expect(router.history.length).toBe(entradasAntes)
  })

  it("resposta de excluir que chega depois de sair não navega, mas limpa o cache", async () => {
    const router = criarRouter(["/app/pergunta/p1"])
    await router.load()
    const escopo = "a".repeat(32)
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDaPergunta(escopo, "p1"), { pergunta: { id: "p1" }, respostas: [] })
    cliente.setQueryData(chaveDasSalvas(escopo), ["p1"])

    await aposExcluirPergunta({
      router: router as unknown as Rotador,
      cliente,
      escopo,
      perguntaId: "p1",
      origem: "/comunidade",
      aindaNaTela: false,
    })
    expect(router.state.location.pathname).toBe("/pergunta/p1")
    expect(cliente.getQueryData(chaveDaPergunta(escopo, "p1"))).toBeUndefined()
    expect(cliente.getQueryData(chaveDasSalvas(escopo))).toBeUndefined()
  })
})
