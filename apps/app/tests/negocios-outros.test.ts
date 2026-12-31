import { InfiniteQueryObserver, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { Negocio } from "@/lib/dados/negocios"
import { chaveDaLista, opcoesDaLista } from "@/src/negocios/consulta"
import { daVilaPrimeiro } from "@/src/negocios/vila"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { OutrosNegocios } from "@/src/telas/negocios/OutrosNegocios"

const CONTA = "a".repeat(32)

const resumo = (id: string, nome: string, categoria: string, categoriaNome: string) => ({
  id,
  nome,
  categoria,
  categoriaNome,
  descricao: null,
  reivindicado: false,
  indicacoes: 0,
  salvo: false,
})
const SALAO = resumo("b1", "Salão Aberto", "beleza", "Beleza")
const BELEZA = [
  SALAO,
  resumo("b2", "Barbearia Dois", "beleza", "Beleza"),
  { ...resumo("b3", "Unhas Três", "beleza", "Beleza"), vila: "entrega" },
]
const COMIDA = [
  resumo("c1", "Bolos Um", "alimentacao", "Alimentação"),
  resumo("c2", "Bolos Dois", "alimentacao", "Alimentação"),
]

beforeEach(() => fixarEscopoDaConta(CONTA))
afterEach(() => vi.unstubAllGlobals())

/** O servidor filtra pela categoria pedida; sem ela, devolve a cidade inteira. */
function servidor() {
  return vi.fn(async (entrada: RequestInfo | URL) => {
    const categoria = new URL(String(entrada), "http://app.test").searchParams.get("categoria")
    const negocios = [...BELEZA, ...COMIDA].filter(
      (n) => categoria === null || n.categoria === categoria,
    )
    return Response.json({ negocios, categorias: [], cidade: "Manaus", proximo: null })
  })
}

it("sugere só negócios da mesma categoria, sem o próprio", async () => {
  const fetch = servidor()
  vi.stubGlobal("fetch", fetch)
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnMount: false } },
  })
  // A lista da cidade inteira já lida não serve de sugestão.
  await cliente.fetchInfiniteQuery(opcoesDaLista(CONTA, null))
  const elemento = createElement(
    QueryClientProvider,
    { client: cliente },
    createElement(OutrosNegocios, { negocio: SALAO as unknown as Negocio, abrir: vi.fn() }),
  )
  expect(renderToStaticMarkup(elemento)).not.toContain("Bolos Um")

  // A tela registrou a consulta que quer ler; ela é buscada como no navegador.
  const chave = chaveDaLista(CONTA, "beleza")
  expect(cliente.getQueryCache().find({ queryKey: chave })).toBeDefined()
  const observador = new InfiniteQueryObserver(cliente, opcoesDaLista(CONTA, "beleza"))
  await observador.refetch()
  expect(String(fetch.mock.calls.at(-1)?.[0])).toContain("categoria=beleza")

  const html = renderToStaticMarkup(elemento)
  expect(html).toContain("Também em Beleza")
  expect(html).toContain("Barbearia Dois")
  expect(html).toContain("Unhas Três")
  expect(html).toContain("Entrega na vila")
  expect(html).not.toContain("Na vila")
  expect(html).not.toContain("Salão Aberto")
  expect(html).not.toContain("Bolos")
})

it("os da vila vêm primeiro e, entre iguais, os indicados; sem marca, a ordem do servidor", () => {
  const ordem = (itens: Parameters<typeof daVilaPrimeiro>[0]) =>
    daVilaPrimeiro(itens).map((item) => (item as { id?: string }).id)
  const item = (id: string, indicacoes: number, vila?: "mora" | "entrega") => ({
    id,
    indicacoes,
    ...(vila === undefined ? {} : { vila }),
  })
  expect(
    ordem([item("a", 0), item("b", 5), item("c", 0, "entrega"), item("d", 1, "mora")]),
  ).toEqual(["d", "c", "b", "a"])
  expect(ordem([item("a", 0), item("b", 5)])).toEqual(["a", "b"])
})
