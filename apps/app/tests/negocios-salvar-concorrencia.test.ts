import { QueryClient, QueryObserver } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ListaDeNegocios, Negocio, ResumoDoNegocio } from "@/lib/dados/negocios"
import { buscarNegocio } from "@/lib/dados/negocios"
import type { NovoAviso } from "@/src/ds"
import { chaveDaFicha, chaveDaLista } from "@/src/negocios/consulta"
import { alternarSalvo } from "@/src/negocios/useSalvar"

const ID = "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60"
const CONTA = "c".repeat(32)

function resumo(salvo: boolean): ResumoDoNegocio {
  return {
    id: ID,
    nome: "Climatiza",
    categoria: "assistencia_tecnica",
    categoriaNome: "Assistência técnica",
    descricao: null,
    reivindicado: true,
    indicacoes: 0,
    salvo,
  }
}

function pagina(salvo: boolean): ListaDeNegocios {
  return {
    negocios: [resumo(salvo)],
    categorias: [{ id: "assistencia_tecnica", nome: "Assistência técnica" }],
    cidade: "Cidade Nova",
    proximo: null,
    comFotos: 0,
  }
}

function negocio(salvo: boolean): Negocio {
  return {
    ...resumo(salvo),
    cidade: "Cidade Nova",
    salvo,
    instagram: null,
    linkExterno: null,
    telefone: null,
    telefoneSecundario: null,
    podePedir: true,
    servicos: [],
    horario: null,
    bairros: [],
    modos: [],
    pagamentos: [],
    fotos: [],
  }
}

function negocioDoServidor(salvo: boolean): Record<string, unknown> {
  return { negocio: negocio(salvo) }
}

function semear(cliente: QueryClient, escopo: string, salvo: boolean): void {
  cliente.setQueryData(chaveDaLista(escopo, null), {
    pages: [pagina(salvo)],
    pageParams: [null],
  })
  cliente.setQueryData(chaveDaFicha(escopo, ID), negocio(salvo), {
    updatedAt: Date.now(),
  })
}

function fichaLida(cliente: QueryClient, escopo: string): Negocio | undefined {
  return cliente.getQueryData<Negocio>(chaveDaFicha(escopo, ID))
}

function listaSalva(cliente: QueryClient, escopo: string): boolean | undefined {
  const dados = cliente.getQueryData<{ pages: ListaDeNegocios[] }>(chaveDaLista(escopo, null))
  return dados?.pages[0]?.negocios[0]?.salvo
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("salvar compartilhado entre lista e ficha", () => {
  it("a mesma conta e negócio tem uma trava só: o segundo toque em paralelo é ignorado", async () => {
    let liberar: (() => void) | undefined
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/salvo") && init?.method === "POST") {
        await new Promise<void>((resolve) => {
          liberar = resolve
        })
        return new Response(JSON.stringify({ salvo: true }), { status: 200 })
      }
      throw new Error(`chamada inesperada: ${url}`)
    })
    vi.stubGlobal("fetch", fetch)
    const cliente = new QueryClient()
    semear(cliente, CONTA, false)
    const avisos: NovoAviso[] = []
    const avisar = (aviso: NovoAviso) => {
      avisos.push(aviso)
    }

    const primeira = alternarSalvo({ cliente, escopo: CONTA, id: ID, salvoAtual: false, avisar })
    const segunda = await alternarSalvo({
      cliente,
      escopo: CONTA,
      id: ID,
      salvoAtual: false,
      avisar,
    })
    expect(segunda).toEqual({ tipo: "ignorado" })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fichaLida(cliente, CONTA)?.salvo).toBe(true)
    expect(listaSalva(cliente, CONTA)).toBe(true)

    liberar?.()
    await expect(primeira).resolves.toEqual({ tipo: "sucesso" })
    expect(avisos[0]?.texto).toBe("Salvo")
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(cliente.getQueryState(chaveDaFicha(CONTA, ID))?.isInvalidated).toBe(true)
    expect(cliente.getQueryState(chaveDaLista(CONTA, null))?.isInvalidated).toBe(true)
  })

  it("outra conta não é bloqueada pela trava da primeira (negativo)", async () => {
    const liberar: (() => void)[] = []
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/salvo") && init?.method === "POST") {
        await new Promise<void>((resolve) => liberar.push(resolve))
        return new Response(JSON.stringify({ salvo: true }), { status: 200 })
      }
      throw new Error(`chamada inesperada: ${url}`)
    })
    vi.stubGlobal("fetch", fetch)
    const cliente = new QueryClient()
    const outra = "d".repeat(32)
    semear(cliente, CONTA, false)
    semear(cliente, outra, false)
    const avisar = () => {}

    const a = alternarSalvo({ cliente, escopo: CONTA, id: ID, salvoAtual: false, avisar })
    const b = alternarSalvo({ cliente, escopo: outra, id: ID, salvoAtual: false, avisar })
    await vi.waitFor(() => expect(liberar.length).toBe(2))
    for (const soltar of liberar) soltar()
    await expect(Promise.all([a, b])).resolves.toEqual([{ tipo: "sucesso" }, { tipo: "sucesso" }])
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it("cancela a leitura em voo antes do otimista e invalida ao terminar", async () => {
    let liberarEscrita: (() => void) | undefined
    const sinais: AbortSignal[] = []
    let leituras = 0
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/salvo") && init?.method === "POST") {
        await new Promise<void>((resolve) => {
          liberarEscrita = resolve
        })
        return new Response(JSON.stringify({ salvo: true }), { status: 200 })
      }
      if (url === `/api/app/negocios/${ID}`) {
        leituras += 1
        const sinal = init?.signal ?? undefined
        if (sinal) sinais.push(sinal)
        if (leituras === 1) {
          return await new Promise<Response>((_, reject) => {
            sinal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"))
            })
          })
        }
        return new Response(JSON.stringify(negocioDoServidor(true)), { status: 200 })
      }
      throw new Error(`chamada inesperada: ${url}`)
    })
    vi.stubGlobal("fetch", fetch)
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDaLista(CONTA, null), {
      pages: [pagina(false)],
      pageParams: [null],
    })
    cliente.setQueryData(chaveDaFicha(CONTA, ID), negocio(false), {
      updatedAt: Date.now() - 60_000,
    })
    const observador = new QueryObserver<Negocio>(cliente, {
      queryKey: chaveDaFicha(CONTA, ID),
      queryFn: ({ signal }) => buscarNegocio(ID, { signal }),
      staleTime: 0,
      retry: false,
    })
    const cancelarLeitura = observador.subscribe(() => {})
    await vi.waitFor(() => expect(sinais.length).toBe(1))

    const promessa = alternarSalvo({
      cliente,
      escopo: CONTA,
      id: ID,
      salvoAtual: false,
      avisar: () => {},
    })
    expect(sinais[0]?.aborted).toBe(true)
    expect(fichaLida(cliente, CONTA)?.salvo).toBe(true)
    expect(listaSalva(cliente, CONTA)).toBe(true)

    liberarEscrita?.()
    await expect(promessa).resolves.toEqual({ tipo: "sucesso" })
    await vi.waitFor(() => expect(leituras).toBe(2))
    expect(cliente.getQueryState(chaveDaLista(CONTA, null))?.isInvalidated).toBe(true)
    cancelarLeitura()
  })

  it("recusa do servidor devolve o favorito nas duas leituras e avisa", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ erro: "x" }), { status: 503 }))
    vi.stubGlobal("fetch", fetch)
    const cliente = new QueryClient()
    semear(cliente, CONTA, false)
    const avisos: NovoAviso[] = []
    const resultado = await alternarSalvo({
      cliente,
      escopo: CONTA,
      id: ID,
      salvoAtual: false,
      avisar: (aviso) => {
        avisos.push(aviso)
      },
    })
    expect(resultado).toEqual({
      tipo: "recusa",
      mensagem: "O serviço está indisponível agora. Tente de novo em instantes.",
    })
    expect(fichaLida(cliente, CONTA)?.salvo).toBe(false)
    expect(listaSalva(cliente, CONTA)).toBe(false)
    expect(avisos[0]).toMatchObject({
      texto: "O serviço está indisponível agora. Tente de novo em instantes.",
      tipo: "erro",
    })
  })
})
