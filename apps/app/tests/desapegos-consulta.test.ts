import { afterEach, describe, expect, it, vi } from "vitest"
import type { ListaDoMercado } from "@/lib/dados/mercado"
import {
  chaveDaLista,
  chaveDoAnuncio,
  juntarDesapegos,
  opcoesDaLista,
} from "@/src/desapegos/consulta"
import {
  FILTROS_DOS_DESAPEGOS_VAZIOS,
  type FiltrosDosDesapegos,
  urlDosDesapegos,
} from "@/src/desapegos/filtros-url"

const ESCOPO = "a".repeat(32)

function bruto(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    tipo: "item" as const,
    titulo: `Anúncio ${id}`,
    descricao: "Descrição",
    precoCents: 25_000,
    deal: null,
    bairro: "Centro",
    cidade: "Manaus",
    status: "active",
    mesDaMudanca: null,
    condicao: "used",
    categoria: "casa_moveis",
    quartos: null,
    tipoImovel: null,
    areaM2: null,
    condoFeeCents: null,
    foto: "https://exemplo.invalid/foto",
    salvo: false,
    criadoEm: "2026-12-20T12:00:00.000Z",
    localizacaoPublica: "aproximada" as const,
    cep: null,
    retirada: "Na portaria",
    disponivelAte: "2026-12-30",
    naListaAte: "2026-12-30",
    pagamento: null,
    mexidoEm: null,
    doado: false,
    ...extra,
  }
}

function pagina(ids: readonly string[], extra: Partial<ListaDoMercado> = {}): ListaDoMercado {
  return {
    anuncios: ids.map((id) => bruto(id)),
    proximo: null,
    cidade: "Manaus",
    ...extra,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("chaves e junção das páginas", () => {
  const filtros: FiltrosDosDesapegos = {
    ...FILTROS_DOS_DESAPEGOS_VAZIOS,
    categoria: "casa_moveis",
    condicoes: ["used"],
    precoMaxCents: 0,
  }

  it("a chave leva a conta e o endereço canônico dos filtros", () => {
    expect(chaveDaLista(ESCOPO, filtros)).toEqual([
      "desapegos",
      ESCOPO,
      "lista",
      urlDosDesapegos(filtros),
    ])
    expect(chaveDaLista(ESCOPO, { ...filtros })).toEqual(chaveDaLista(ESCOPO, filtros))
    expect(chaveDaLista("b".repeat(32), filtros)).not.toEqual(chaveDaLista(ESCOPO, filtros))
    expect(chaveDoAnuncio(ESCOPO, "a1")).toEqual(["desapegos", ESCOPO, "anuncio", "a1"])
  })

  it("junta páginas sem repetir id e mantém o cursor da última página compatível", () => {
    expect(juntarDesapegos([])).toBeNull()
    expect(
      juntarDesapegos([
        pagina(["a1", "a2"], { proximo: "c1" }),
        pagina(["a2", "a3"], { proximo: "c2" }),
      ]),
    ).toEqual({
      anuncios: [bruto("a1"), bruto("a2"), bruto("a3")],
      proximo: "c2",
      cidade: "Manaus",
    })
  })

  it("página de outra cidade não é somada: só vale a primeira", () => {
    const juntada = juntarDesapegos([
      pagina(["a1", "a2"], { proximo: "c1" }),
      pagina(["a3"], { proximo: "c2", cidade: "Belém" }),
    ])
    expect(juntada).toEqual({
      anuncios: [bruto("a1"), bruto("a2")],
      proximo: "c1",
      cidade: "Manaus",
    })
  })
})

describe("opções da consulta da lista", () => {
  it("consulta filtros no servidor e leva o cursor como depois", async () => {
    const buscar = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit): Promise<Response> =>
        new Response(
          JSON.stringify({
            anuncios: [
              bruto("a1", { salvo: true, retirada: null, disponivelAte: null }),
              bruto("a2", { status: "sold", precoCents: 0, doado: true }),
            ],
            proximo: "cursor-2",
            cidade: "Manaus",
          }),
          { status: 200 },
        ),
    )
    vi.stubGlobal("fetch", buscar)
    const filtros: FiltrosDosDesapegos = {
      q: "sofá",
      categoria: "casa_moveis",
      condicoes: ["new", "used"],
      somenteDoacao: true,
      bairro: "Centro",
      precoMinCents: 0,
      precoMaxCents: 0,
      ordem: "price_asc",
    }
    const opcoes = opcoesDaLista(ESCOPO, filtros)
    expect(opcoes.queryKey).toEqual(["desapegos", ESCOPO, "lista", urlDosDesapegos(filtros)])
    expect(opcoes.initialPageParam).toBeNull()
    const consulta = opcoes.queryFn as unknown as (contexto: {
      signal: AbortSignal
      pageParam: string | null
    }) => Promise<ListaDoMercado>
    const lista = await consulta({
      signal: new AbortController().signal,
      pageParam: "cursor|a1",
    })
    expect(buscar).toHaveBeenCalledTimes(1)
    const url = new URL(String(buscar.mock.calls[0]?.[0]), "https://bivaque.invalid")
    expect(url.pathname).toBe("/api/app/mercado")
    expect(url.searchParams.get("tipo")).toBe("item")
    expect(url.searchParams.get("ordem")).toBe("price_asc")
    expect(url.searchParams.get("q")).toBe("sofá")
    expect(url.searchParams.get("bairro")).toBe("Centro")
    expect(url.searchParams.get("categoria")).toBe("casa_moveis")
    expect(url.searchParams.getAll("condicao")).toEqual(["new", "used"])
    expect(url.searchParams.get("doacao")).toBe("1")
    expect(url.searchParams.get("preco_min")).toBe("0")
    expect(url.searchParams.get("preco_max")).toBe("0")
    expect(url.searchParams.get("depois")).toBe("cursor|a1")

    expect(lista.anuncios[0]).toMatchObject({
      id: "a1",
      salvo: true,
      retirada: null,
      disponivelAte: null,
      naListaAte: "2026-12-30",
      pagamento: null,
      mexidoEm: null,
      doado: false,
    })
    expect(lista.anuncios[1]).toMatchObject({ id: "a2", status: "sold", doado: true })
    expect(lista.proximo).toBe("cursor-2")
    expect((opcoes.getNextPageParam as (ultima: ListaDoMercado) => string | undefined)(lista)).toBe(
      "cursor-2",
    )
    expect(
      (opcoes.getNextPageParam as (ultima: ListaDoMercado) => string | undefined)(pagina(["a1"])),
    ).toBeUndefined()
  })

  it("sem filtros ativos manda só o tipo e a ordem; filtros vazios não vão", async () => {
    const buscar = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit): Promise<Response> =>
        new Response(JSON.stringify({ anuncios: [], proximo: null, cidade: null }), {
          status: 200,
        }),
    )
    vi.stubGlobal("fetch", buscar)
    const opcoes = opcoesDaLista(ESCOPO, { ...FILTROS_DOS_DESAPEGOS_VAZIOS, q: "  " })
    const consulta = opcoes.queryFn as unknown as (contexto: {
      signal: AbortSignal
      pageParam: string | null
    }) => Promise<ListaDoMercado>
    await consulta({ signal: new AbortController().signal, pageParam: null })
    const url = new URL(String(buscar.mock.calls[0]?.[0]), "https://bivaque.invalid")
    expect([...url.searchParams.keys()]).toEqual(["tipo", "ordem"])
    expect(url.searchParams.get("ordem")).toBe("recent")
  })
})
