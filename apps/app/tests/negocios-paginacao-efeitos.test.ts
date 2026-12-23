import { InfiniteQueryObserver, QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { chaveDaLista, opcoesDaLista } from "@/src/negocios/consulta"
import { FILTROS_DE_NEGOCIOS_VAZIOS, type FiltrosDeNegocios } from "@/src/negocios/filtros"
import { aindaVaiCarregarLista, deveBuscarProximaPagina } from "@/src/negocios/paginacao"

const CONTA = "a".repeat(32)

function resumo(id: string, nome: string): ResumoDoNegocio {
  return {
    id,
    nome,
    categoria: "assistencia_tecnica",
    categoriaNome: "Assistência técnica",
    descricao: null,
    reivindicado: false,
    indicacoes: 0,
  }
}

function corpo(negocios: Record<string, unknown>[], proximo: string | null): Response {
  return new Response(
    JSON.stringify({
      negocios,
      categorias: [{ id: "assistencia_tecnica", nome: "Assistência técnica" }],
      cidade: "Cidade Nova",
      proximo,
    }),
    { status: 200 },
  )
}

function jsonDe(negocio: ResumoDoNegocio): Record<string, unknown> {
  return {
    id: negocio.id,
    nome: negocio.nome,
    categoria: negocio.categoria,
    categoriaNome: negocio.categoriaNome,
    descricao: negocio.descricao,
    reivindicado: negocio.reivindicado,
    indicacoes: negocio.indicacoes,
  }
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** O mesmo passo que o efeito da Lista executa quando os dados/`isFetching` mudam. */
function motorDaLista(
  observador: {
    getCurrentResult(): {
      data?: unknown
      hasNextPage: boolean
      isFetchingNextPage: boolean
      isFetching: boolean
      isFetchNextPageError: boolean
      fetchStatus: string
    }
    fetchNextPage(): Promise<unknown>
    subscribe(listener: (resultado: unknown) => void): () => void
  },
  filtros: { atual: FiltrosDeNegocios },
) {
  const passo = () => {
    const resultado = observador.getCurrentResult()
    if (resultado.isFetching) return
    const deve = deveBuscarProximaPagina({
      filtros: filtros.atual,
      temDados: resultado.data !== undefined,
      temMais: resultado.hasNextPage,
      buscandoProxima: resultado.isFetchingNextPage,
      buscando: resultado.isFetching,
      erroProxima: resultado.isFetchNextPageError,
      pausada: resultado.fetchStatus === "paused",
      semPermissao: false,
    })
    if (!deve) return
    void observador.fetchNextPage().catch(() => {})
  }
  const cancelar = observador.subscribe(passo)
  passo()
  return { passo, cancelar }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("paginação automática com QueryClient real", () => {
  it("trocar de recorte para busca continua o percurso até acabar o cursor", async () => {
    let pedidos = 0
    let emVoo = 0
    let maxEmVoo = 0
    const fetch = vi.fn(async (entrada: string | URL | Request) => {
      const url =
        typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url
      pedidos += 1
      emVoo += 1
      maxEmVoo = Math.max(maxEmVoo, emVoo)
      await esperar(5)
      emVoo -= 1
      const depois = new URL(url, "http://x").searchParams.get("depois")
      if (depois === null) return corpo([jsonDe(resumo("n1", "Climatiza"))], "c1")
      if (depois === "c1") return corpo([jsonDe(resumo("n2", "Chaveiro Bom"))], "c2")
      return corpo([jsonDe(resumo("n3", "Chaveiro Central"))], null)
    })
    vi.stubGlobal("fetch", fetch)

    const cliente = new QueryClient()
    const observador = new InfiniteQueryObserver(cliente, opcoesDaLista(CONTA, null))
    const filtros = { atual: FILTROS_DE_NEGOCIOS_VAZIOS as FiltrosDeNegocios }
    const motor = motorDaLista(observador, filtros)
    try {
      await vi.waitFor(() => expect(observador.getCurrentResult().data?.pages.length).toBe(1))
      await esperar(20)
      // Sem recorte local, não percorre sozinho: só a primeira página.
      expect(pedidos).toBe(1)
      expect(observador.getCurrentResult().hasNextPage).toBe(true)

      // A pessoa busca: o efeito roda de novo e agora o cursor é percorrido.
      filtros.atual = { ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "chaveiro" }
      motor.passo()
      await vi.waitFor(() => {
        expect(observador.getCurrentResult().data?.pages.length).toBe(3)
        expect(observador.getCurrentResult().hasNextPage).toBe(false)
      })
      expect(pedidos).toBe(3)
      expect(maxEmVoo).toBe(1)
    } finally {
      motor.cancelar()
      cliente.clear()
    }
  })

  it("cancelar a página em voo (salvar/indicar) não deixa mais negócios preso", async () => {
    const tentativas: string[] = []
    const fetch = vi.fn(
      async (entrada: string | URL | Request, init?: RequestInit): Promise<Response> => {
        const url =
          typeof entrada === "string"
            ? entrada
            : entrada instanceof URL
              ? entrada.href
              : entrada.url
        const depois = new URL(url, "http://x").searchParams.get("depois")
        tentativas.push(`${depois ?? "primeira"}#${tentativas.length}`)
        if (depois === null) return corpo([jsonDe(resumo("n1", "Climatiza"))], "c1")
        if (depois === "c1" && tentativas.filter((item) => item.startsWith("c1#")).length === 1) {
          return await new Promise<Response>((_, rejeitar) => {
            const sinal = init?.signal
            const abortar = () => rejeitar(new DOMException("Aborted", "AbortError"))
            if (sinal?.aborted) abortar()
            else sinal?.addEventListener("abort", abortar)
          })
        }
        if (depois === "c1") return corpo([jsonDe(resumo("n2", "Chaveiro Bom"))], "c2")
        return corpo([jsonDe(resumo("n3", "Chaveiro Central"))], null)
      },
    )
    vi.stubGlobal("fetch", fetch)

    const cliente = new QueryClient()
    const observador = new InfiniteQueryObserver(cliente, opcoesDaLista(CONTA, null))
    const filtros = {
      atual: { ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "climatiza" } as FiltrosDeNegocios,
    }
    const motor = motorDaLista(observador, filtros)
    try {
      await vi.waitFor(() => expect(tentativas.some((item) => item.startsWith("c1#"))).toBe(true))
      expect(observador.getCurrentResult().isFetchingNextPage).toBe(true)

      // Mesmo cancelamento que `alternarSalvo` e `invalidarDepoisDeEscrever` fazem.
      await cliente.cancelQueries({ queryKey: chaveDaLista(CONTA, null) })

      await vi.waitFor(() => {
        expect(observador.getCurrentResult().isFetching).toBe(false)
        expect(observador.getCurrentResult().data?.pages.length).toBeGreaterThanOrEqual(2)
      })
      await vi.waitFor(() => {
        expect(observador.getCurrentResult().data?.pages.length).toBe(3)
        expect(observador.getCurrentResult().hasNextPage).toBe(false)
      })
    } finally {
      motor.cancelar()
      cliente.clear()
    }
  })

  it("erro no meio não vira laço: só volta a buscar por ação de quem usa", async () => {
    let pedidos = 0
    const fetch = vi.fn(async (entrada: string | URL | Request) => {
      const url =
        typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url
      pedidos += 1
      const depois = new URL(url, "http://x").searchParams.get("depois")
      if (depois === null) return corpo([jsonDe(resumo("n1", "Climatiza"))], "c1")
      return new Response(JSON.stringify({ erro: "indisponivel" }), { status: 503 })
    })
    vi.stubGlobal("fetch", fetch)

    const cliente = new QueryClient()
    const observador = new InfiniteQueryObserver(cliente, opcoesDaLista(CONTA, null))
    const filtros = {
      atual: { ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "climatiza" } as FiltrosDeNegocios,
    }
    const motor = motorDaLista(observador, filtros)
    try {
      await vi.waitFor(() => {
        expect(observador.getCurrentResult().isFetchNextPageError).toBe(true)
      })
      expect(pedidos).toBe(2)
      await esperar(40)
      expect(pedidos).toBe(2)

      // Trocar de recorte não reabre o percurso sozinho enquanto o erro está de pé.
      filtros.atual = { ...FILTROS_DE_NEGOCIOS_VAZIOS, salvo: true }
      motor.passo()
      await esperar(20)
      expect(pedidos).toBe(2)
      expect(observador.getCurrentResult().data?.pages.length).toBe(1)
    } finally {
      motor.cancelar()
      cliente.clear()
    }
  })
})

describe("decisão de foco pendente da lista", () => {
  const base = {
    filtros: FILTROS_DE_NEGOCIOS_VAZIOS,
    temMais: true,
    buscando: false,
    erroProxima: false,
    pausada: false,
  }

  it("enquanto a lista busca, a linha acionada ainda pode aparecer", () => {
    expect(aindaVaiCarregarLista({ ...base, buscando: true, temMais: false })).toBe(true)
  })

  it("lista terminada sem a linha descarta o foco pendente", () => {
    expect(aindaVaiCarregarLista({ ...base, temMais: false })).toBe(false)
    expect(
      aindaVaiCarregarLista({ ...base, temMais: false, filtros: { ...base.filtros, q: "x" } }),
    ).toBe(false)
  })

  it("recorte local com cursor ainda pode trazer a linha; erro ou pausa descartam", () => {
    const busca = { ...base.filtros, q: "chaveiro" }
    expect(aindaVaiCarregarLista({ ...base, filtros: busca })).toBe(true)
    expect(aindaVaiCarregarLista({ ...base, filtros: busca, erroProxima: true })).toBe(false)
    expect(aindaVaiCarregarLista({ ...base, filtros: busca, pausada: true })).toBe(false)
    expect(aindaVaiCarregarLista({ ...base, filtros: busca, temMais: false })).toBe(false)
  })

  it("sem dados ainda não busca a próxima: a decisão de paginar espera o dado", () => {
    const busca = { ...base.filtros, q: "chaveiro" }
    expect(
      deveBuscarProximaPagina({
        filtros: busca,
        temDados: false,
        temMais: true,
        buscandoProxima: false,
        buscando: false,
        erroProxima: false,
        pausada: false,
        semPermissao: false,
      }),
    ).toBe(false)
  })
})
