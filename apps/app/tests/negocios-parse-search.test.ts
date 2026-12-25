import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  defaultStringifySearch,
} from "@tanstack/react-router"
import { afterEach, describe, expect, it, vi } from "vitest"
import { criarFluxoDaBusca, ESPERA_DA_BUSCA_MS } from "@/src/busca/fluxo"
import { termoDaUrl } from "@/src/busca/termo-url"
import { FILTROS_DE_NEGOCIOS_VAZIOS, lerFiltrosDaLocalizacao } from "@/src/negocios/filtros"
import { destinoDosFiltrosDaLista } from "@/src/negocios/navegacao"
import { estadoComOrigemDaLista, linhaDaOrigem, veioDaLista } from "@/src/negocios/origem"
import { parseSearchDaUrl, stringifySearchDaUrl } from "@/src/negocios/parseSearch"
import { lerFiltrosDaComunidade } from "@/src/perguntas/filtros"

const ID = "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60"

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function criarRoteador(inicial = "/negocios", basepath?: string) {
  vi.stubGlobal("window", { origin: "http://localhost" })
  const raiz = createRootRoute()
  const abas = createRoute({ getParentRoute: () => raiz, id: "abas" })
  const negocios = createRoute({
    getParentRoute: () => abas,
    path: "/negocios",
    component: () => null,
  })
  const negocio = createRoute({
    getParentRoute: () => abas,
    path: "/negocio/$id",
    component: () => null,
  })
  const busca = createRoute({
    getParentRoute: () => abas,
    path: "/busca",
    component: () => null,
  })
  const comunidade = createRoute({
    getParentRoute: () => abas,
    path: "/comunidade",
    component: () => null,
  })
  return createRouter({
    ...(basepath === undefined ? {} : { basepath }),
    routeTree: raiz.addChildren([abas.addChildren([negocios, negocio, busca, comunidade])]),
    history: createMemoryHistory({ initialEntries: [inicial] }),
    parseSearch: parseSearchDaUrl,
    stringifySearch: stringifySearchDaUrl,
    isServer: false,
    scrollRestoration: false,
  })
}

describe("parseSearch preserva q como string", () => {
  it("?q=1e2 digitado no endereço não vira 100", () => {
    expect(parseSearchDaUrl("?q=1e2")).toMatchObject({ q: "1e2" })
    expect(parseSearchDaUrl("?q=0012&salvo=1")).toMatchObject({ q: "0012", salvo: 1 })
    expect(parseSearchDaUrl("?grupo=reparos")).toMatchObject({ grupo: "reparos" })
    expect(parseSearchDaUrl("")).toEqual({})
  })

  it("sem q o parse padrão continua para o resto", () => {
    expect(parseSearchDaUrl("?salvo=1")).toMatchObject({ salvo: 1 })
    expect(parseSearchDaUrl("?q=oi")).toMatchObject({ q: "oi" })
  })

  it("roteador com parseSearchDaUrl entrega q string à tela de Negócios", async () => {
    const roteador = criarRoteador("/negocios?q=1e2")
    await roteador.load()
    expect(roteador.state.location.pathname).toBe("/negocios")
    expect(roteador.state.location.search).toMatchObject({ q: "1e2" })
    expect(typeof (roteador.state.location.search as { q?: unknown }).q).toBe("string")
    expect(
      lerFiltrosDaLocalizacao({
        search: roteador.state.location.search as Readonly<Record<string, unknown>>,
        searchStr: roteador.state.location.searchStr,
      }).q,
    ).toBe("1e2")
  })

  it("a tela de Busca continua lendo o termo do endereço como antes", async () => {
    expect(termoDaUrl("?q=ipiranga")).toBe("ipiranga")
    const roteador = criarRoteador("/busca?q=ipiranga")
    await roteador.load()
    expect(roteador.state.location.search).toMatchObject({ q: "ipiranga" })
    expect(roteador.state.location.searchStr).toBe("?q=ipiranga")
    expect(termoDaUrl(roteador.state.location.searchStr)).toBe("ipiranga")
    expect(termoDaUrl("?q=1e2")).toBe("1e2")
  })
})

describe("q na URL sem aspas e sem reescrever o endereço", () => {
  it.each([
    ["/app/busca?q=42", "/busca", "42"],
    ["/app/busca?q=true", "/busca", "true"],
    ["/app/busca?q=null", "/busca", "null"],
    ["/app/comunidade?q=1e2", "/comunidade", "1e2"],
  ])("%s abre com q=%s texto e endereço cru", async (url, caminho, q) => {
    const roteador = criarRoteador(url, "/app")
    await roteador.load()
    expect(roteador.state.location.pathname).toBe(caminho)
    expect(roteador.state.location.search).toMatchObject({ q })
    expect(roteador.state.location.searchStr).toBe(`?q=${q}`)
    expect(roteador.state.location.href).toBe(`${caminho}?q=${q}`)
    expect(roteador.state.location.publicHref).toBe(url)
    expect(termoDaUrl(roteador.state.location.searchStr)).toBe(q)
    if (caminho === "/comunidade") {
      expect(lerFiltrosDaComunidade(roteador.state.location.searchStr).q).toBe(q)
    }
  })

  it("digitar 42 na caixa de busca mantém o termo e a URL sem aspas", async () => {
    vi.useFakeTimers()
    const roteador = criarRoteador("/app/busca", "/app")
    await roteador.load()
    let navegacao: Promise<void> | undefined
    const fluxo = criarFluxoDaBusca({
      termoInicial: "",
      escopo: () => "conta-teste",
      navegar: (destino) => {
        navegacao = roteador.navigate({ href: destino, replace: true, state: true })
      },
      armazenamento: () => null,
    })
    fluxo.digitar("42")
    await vi.advanceTimersByTimeAsync(ESPERA_DA_BUSCA_MS)
    await navegacao
    expect(roteador.state.location.search).toMatchObject({ q: "42" })
    expect(roteador.state.location.searchStr).toBe("?q=42")
    expect(roteador.state.location.publicHref).toBe("/app/busca?q=42")
    expect(termoDaUrl(roteador.state.location.searchStr)).toBe("42")
    fluxo.destruir()
  })

  it("os demais parâmetros seguem o stringify padrão", () => {
    const outros = { salvo: 1, grupo: "reparos", condicao: ["new", "used"], doacao: true }
    expect(stringifySearchDaUrl(outros)).toBe(defaultStringifySearch(outros))
    const comQ = stringifySearchDaUrl({ ...outros, q: "1e2" })
    expect(comQ).toContain("q=1e2")
    expect(comQ).not.toContain("q=%22")
    expect(comQ).toContain(defaultStringifySearch(outros).slice(1))
    expect(stringifySearchDaUrl({})).toBe("")
  })
})

describe("filtros ao lado da ficha repassam o state", () => {
  it("trocar o filtro na ficha mantém origem e linha no histórico", async () => {
    const roteador = criarRoteador()
    await roteador.navigate({
      to: "/negocio/$id",
      params: { id: ID },
      state: (anterior: unknown) => estadoComOrigemDaLista(anterior, ID),
    })
    expect(veioDaLista(roteador.state.location.state)).toBe(true)
    expect(linhaDaOrigem(roteador.state.location.state)).toBe(ID)

    await roteador.navigate(
      destinoDosFiltrosDaLista({
        pathname: `/negocio/${ID}`,
        filtros: { ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "chaveiro" },
        aoLado: true,
      }),
    )
    expect(roteador.state.location.pathname).toBe(`/negocio/${ID}`)
    expect(roteador.state.location.search).toMatchObject({ q: "chaveiro" })
    expect(veioDaLista(roteador.state.location.state)).toBe(true)
    expect(linhaDaOrigem(roteador.state.location.state)).toBe(ID)
  })
})
