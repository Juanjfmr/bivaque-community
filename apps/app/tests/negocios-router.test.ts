import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  buscaDoRoteador,
  FILTROS_DE_NEGOCIOS_VAZIOS,
  lerFiltrosDaLocalizacao,
} from "@/src/negocios/filtros"
import { estadoComOrigemDaLista, linhaDaOrigem, veioDaLista } from "@/src/negocios/origem"

const ID = "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60"

afterEach(() => {
  vi.unstubAllGlobals()
})

function criarRoteador() {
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
  return createRouter({
    routeTree: raiz.addChildren([abas.addChildren([negocios, negocio])]),
    history: createMemoryHistory({ initialEntries: ["/negocios"] }),
    isServer: false,
    scrollRestoration: false,
  })
}

describe("filtros pelo objeto search do roteador real", () => {
  it("?q=1e2 vai e volta como string, sem virar 100", async () => {
    const roteador = criarRoteador()
    await roteador.navigate({
      to: "/negocios",
      search: buscaDoRoteador({ ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "1e2" }),
    })
    expect(roteador.state.location.pathname).toBe("/negocios")
    expect(roteador.state.location.search).toMatchObject({ q: "1e2" })
    expect(roteador.state.location.searchStr).toContain("%221e2%22")

    const lidos = lerFiltrosDaLocalizacao({
      search: roteador.state.location.search as Readonly<Record<string, unknown>>,
      searchStr: roteador.state.location.searchStr,
    })
    expect(lidos.q).toBe("1e2")

    await roteador.navigate({
      to: "/negocios",
      search: buscaDoRoteador(lidos),
      replace: true,
    })
    expect(roteador.state.location.search).toMatchObject({ q: "1e2" })
    expect(roteador.state.location.searchStr).not.toContain("q=100")
  })

  it("abrir a ficha com origem e filtros mantém a busca e o estado no histórico", async () => {
    const roteador = criarRoteador()
    await roteador.navigate({
      to: "/negocio/$id",
      params: { id: ID },
      search: buscaDoRoteador({
        ...FILTROS_DE_NEGOCIOS_VAZIOS,
        q: "1e2",
        salvo: true,
      }),
      state: (anterior: unknown) => estadoComOrigemDaLista(anterior, ID),
    })
    expect(roteador.state.location.pathname).toBe(`/negocio/${ID}`)
    expect(roteador.state.location.search).toMatchObject({ q: "1e2", salvo: true })
    expect(veioDaLista(roteador.state.location.state)).toBe(true)
    expect(linhaDaOrigem(roteador.state.location.state)).toBe(ID)

    // Trocar filtro ao lado da ficha continua na ficha, sem perder o parâmetro.
    await roteador.navigate({
      to: `/negocio/${ID}`,
      search: buscaDoRoteador({
        ...FILTROS_DE_NEGOCIOS_VAZIOS,
        q: "chaveiro",
      }),
      replace: true,
    })
    expect(roteador.state.location.pathname).toBe(`/negocio/${ID}`)
    expect(roteador.state.location.search).toMatchObject({ q: "chaveiro" })
  })

  it("filtro no padrão não escreve busca vazia no endereço", async () => {
    const roteador = criarRoteador()
    await roteador.navigate({
      to: "/negocios",
      search: buscaDoRoteador({ ...FILTROS_DE_NEGOCIOS_VAZIOS, grupo: "reparos" }),
    })
    expect(roteador.state.location.search).toMatchObject({ grupo: "reparos" })
    expect(roteador.state.location.searchStr).not.toContain("q=")
    expect(roteador.state.location.searchStr).not.toContain("salvo")
  })
})
