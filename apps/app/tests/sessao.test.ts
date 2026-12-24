import { QueryClient, QueryObserver } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { passoDaJornada } from "../src/entrada/jornada"
import { FalhaDaEntrada, verificarCodigo } from "../src/entrada/servidor"
import {
  AVISO_DE_TROCA_DE_CONTA,
  avisarMudancaDeSessao,
  limparCacheAoMudarConta,
} from "../src/sessao/cache"
import { sairDaContaNoApp } from "../src/sessao/sair"
import { lerSessao, type Sessao } from "../src/sessao/sessao"
import { CHAVE_DA_SESSAO, falhaDaSessaoSemDado } from "../src/sessao/useSessao"

// A sessão é o único lugar que diz visitante, meio da entrada ou conta, com o
// nível vindo de /entry/verification. Falha de leitura nunca vira "visitante".

const fetchFalso = vi.fn()

type RespostaFalsa = { status: number; corpo?: unknown }

function responderPorRota(rotas: Partial<Record<"progress" | "verification", RespostaFalsa>>) {
  fetchFalso.mockImplementation(async (url: string) => {
    const chave = url.includes("/verification") ? "verification" : "progress"
    const resposta = rotas[chave]
    if (resposta === undefined) throw new Error(`rota inesperada: ${url}`)
    return {
      status: resposta.status,
      ok: resposta.status < 400,
      json: async () => resposta.corpo ?? {},
    }
  })
}

const progresso = (etapa: string, estado: Record<string, unknown> = {}) => ({
  autenticado: true,
  via: "cookie",
  aceite: true,
  progresso: { versao: 3, etapa, estado },
})

beforeEach(() => {
  fetchFalso.mockReset()
  vi.stubGlobal("fetch", fetchFalso)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("sessão", () => {
  it("sem sessão é visitante e a verificação que corre junto não vira erro", async () => {
    responderPorRota({
      progress: { status: 401, corpo: { autenticado: false } },
      verification: { status: 401, corpo: { erro: "sem-sessao" } },
    })
    await expect(lerSessao()).resolves.toEqual({ estado: "visitante" })
    const chamadas = fetchFalso.mock.calls.map((chamada) => String((chamada as [string])[0]))
    expect([...chamadas].sort()).toEqual(["/api/app/entry/progress", "/api/app/entry/verification"])
  })

  it("sem sessão, falha da verificação em paralelo não vira erro", async () => {
    responderPorRota({
      progress: { status: 401, corpo: { autenticado: false } },
      verification: { status: 503, corpo: { erro: "leitura-indisponivel" } },
    })
    await expect(lerSessao()).resolves.toEqual({ estado: "visitante" })
  })

  it("falha do progresso sobe como erro mesmo com a verificação falhando junto", async () => {
    fetchFalso.mockImplementation(async (url: string) => {
      if (String(url).includes("/verification")) {
        return { status: 503, ok: false, json: async () => ({ erro: "leitura-indisponivel" }) }
      }
      throw new Error("offline")
    })
    await expect(lerSessao()).rejects.toMatchObject({ codigo: "rede", status: 0 })
  })

  it("pede progresso e verificação juntos, sem esperar um pelo outro", async () => {
    let soltarProgresso: (() => void) | undefined
    const progressoPendente = new Promise<void>((resolver) => {
      soltarProgresso = resolver
    })
    fetchFalso.mockImplementation(async (url: string) => {
      if (String(url).includes("/verification")) {
        return {
          status: 200,
          ok: true,
          json: async () => ({ nivel: 2, status: "verified", membroDaCidade: true }),
        }
      }
      await progressoPendente
      return { status: 200, ok: true, json: async () => progresso("inicio") }
    })
    const sessao = lerSessao()
    expect(fetchFalso).toHaveBeenCalledTimes(2)
    soltarProgresso?.()
    await expect(sessao).resolves.toMatchObject({ estado: "conta", nivel: 2 })
  })

  it("autenticado no meio da entrada devolve o passo real, o progresso e o nível", async () => {
    responderPorRota({
      progress: { status: 200, corpo: progresso("cidade", { cidade: "Recife" }) },
      verification: {
        status: 200,
        corpo: { autenticado: true, nivel: 0, status: null, membroDaCidade: false },
      },
    })
    const sessao = await lerSessao()
    expect(sessao.estado).toBe("entrada")
    if (sessao.estado !== "entrada") throw new Error("esperava o estado de entrada")
    expect(sessao.passo).toBe("cidade")
    expect(sessao.nivel).toBe(0)
    expect(sessao.progresso.cidade).toBe("Recife")
  })

  it("etapa final com nível 1 é conta de primeiro acesso", async () => {
    responderPorRota({
      progress: { status: 200, corpo: progresso("inicio") },
      verification: {
        status: 200,
        corpo: { autenticado: true, nivel: 1, status: "pending", membroDaCidade: true },
      },
    })
    await expect(lerSessao()).resolves.toMatchObject({
      estado: "conta",
      nivel: 1,
      escopo: expect.any(String),
    })
  })

  it("etapa final com nível 2 é conta confirmada", async () => {
    responderPorRota({
      progress: { status: 200, corpo: progresso("inicio") },
      verification: {
        status: 200,
        corpo: { autenticado: true, nivel: 2, status: "verified", membroDaCidade: true },
      },
    })
    await expect(lerSessao()).resolves.toMatchObject({
      estado: "conta",
      nivel: 2,
      escopo: expect.any(String),
    })
  })

  it("falha de rede é erro, nunca visitante", async () => {
    fetchFalso.mockRejectedValue(new Error("offline"))
    await expect(lerSessao()).rejects.toBeInstanceOf(FalhaDaEntrada)
    await expect(lerSessao()).rejects.toMatchObject({ codigo: "rede", status: 0 })
  })

  it("verificação indisponível é erro recuperável, nunca visitante", async () => {
    responderPorRota({
      progress: { status: 200, corpo: progresso("inicio") },
      verification: { status: 503, corpo: { erro: "leitura-indisponivel" } },
    })
    await expect(lerSessao()).rejects.toBeInstanceOf(FalhaDaEntrada)
    await expect(lerSessao()).rejects.toMatchObject({ codigo: "leitura-indisponivel", status: 503 })
  })

  it("verificação 401 é saída: visitante, nunca erro", async () => {
    responderPorRota({
      progress: { status: 200, corpo: progresso("inicio") },
      verification: { status: 401, corpo: { erro: "sem-sessao" } },
    })
    await expect(lerSessao()).resolves.toEqual({ estado: "visitante" })
  })

  it("nível fora de 0, 1 e 2 é erro de leitura, nunca um nível inventado", async () => {
    responderPorRota({
      progress: { status: 200, corpo: progresso("inicio") },
      verification: {
        status: 200,
        corpo: { autenticado: true, nivel: 5, status: "verified", membroDaCidade: true },
      },
    })
    await expect(lerSessao()).rejects.toMatchObject({ codigo: "verificacao-indisponivel" })
  })
})

describe("erro de sessão na tela", () => {
  it("falha ao reler não apaga a sessão já carregada", async () => {
    const cliente = new QueryClient()
    const sessaoDaConta: Sessao = { estado: "conta", escopo: "conta-a", nivel: 2 }
    let falhar = false
    const observador = new QueryObserver(cliente, {
      queryKey: CHAVE_DA_SESSAO,
      queryFn: async () => {
        if (falhar) throw new FalhaDaEntrada("rede", 0)
        return sessaoDaConta
      },
      retry: false,
    })
    const cancelar = observador.subscribe(() => {})
    await vi.waitFor(() => expect(observador.getCurrentResult().data).toEqual(sessaoDaConta))

    falhar = true
    await observador.refetch().catch(() => undefined)
    const resultado = observador.getCurrentResult()
    expect(resultado.isError).toBe(true)
    expect(resultado.data).toEqual(sessaoDaConta)
    expect(falhaDaSessaoSemDado(resultado)).toBe(false)
    cancelar()
  })

  it("sem sessão carregada, o erro ocupa a tela", async () => {
    const cliente = new QueryClient()
    const observador = new QueryObserver(cliente, {
      queryKey: CHAVE_DA_SESSAO,
      queryFn: async (): Promise<Sessao> => {
        throw new FalhaDaEntrada("rede", 0)
      },
      retry: false,
    })
    const cancelar = observador.subscribe(() => {})
    await vi.waitFor(() => expect(observador.getCurrentResult().isError).toBe(true))
    expect(falhaDaSessaoSemDado(observador.getCurrentResult())).toBe(true)
    cancelar()
  })
})

it.each([
  ["pending", "in_review", "documento-em-analise", "analise"],
  ["rejected", "in_review", "documento-em-analise", "analise"],
  ["rejected", undefined, "documento-indisponivel", "analise"],
  ["rejected", "needs_replacement", "nao-encontrada", "cpf"],
  ["verified", undefined, "confirmada", "cidade"],
])("retoma a entrada com vínculo %s e documento %s", async (status, documento, estado, passo) => {
  responderPorRota({
    progress: { status: 200, corpo: progresso("vinculo") },
    verification: {
      status: 200,
      corpo: { status, documento, nivel: 0, membroDaCidade: false },
    },
  })
  const sessao = await lerSessao()
  if (sessao.estado !== "entrada") throw new Error("esperava o estado de entrada")
  expect(sessao.progresso.verificacao).toBe(estado)
  expect(passoDaJornada(sessao.progresso)).toBe(passo)
})

describe("cache do Query ao trocar de conta", () => {
  it("o aviso relê a sessão ativa sem mostrar o dado da conta anterior", async () => {
    vi.stubGlobal("window", new EventTarget())
    const cliente = new QueryClient()
    limparCacheAoMudarConta(cliente)
    let atual: Sessao = { estado: "conta", escopo: "conta-a", nivel: 2 }
    let consultas = 0
    const observador = new QueryObserver(cliente, {
      queryKey: CHAVE_DA_SESSAO,
      queryFn: async () => {
        consultas += 1
        await Promise.resolve()
        return atual
      },
      retry: false,
    })
    const cancelar = observador.subscribe(() => {})
    await vi.waitFor(() => expect(observador.getCurrentResult().data).toEqual(atual))
    expect(consultas).toBe(1)

    atual = { estado: "visitante" }
    avisarMudancaDeSessao()

    expect(observador.getCurrentResult().status).toBe("pending")
    expect(observador.getCurrentResult().data).toBeUndefined()
    await vi.waitFor(() => expect(observador.getCurrentResult().data).toEqual(atual))
    expect(consultas).toBe(2)
    cancelar()
  })

  it("o aviso descarta consultas inativas da conta anterior", () => {
    vi.stubGlobal("window", new EventTarget())
    const cliente = new QueryClient()
    limparCacheAoMudarConta(cliente)
    cliente.setQueryData(["perfil"], { nome: "Conta antiga" })

    avisarMudancaDeSessao()

    expect(cliente.getQueryData(["perfil"])).toBeUndefined()
    expect(cliente.getQueryCache().find({ queryKey: ["perfil"] })).toBeUndefined()
  })

  it("cancelar o aviso para de reler o cache", () => {
    vi.stubGlobal("window", new EventTarget())
    const cliente = new QueryClient()
    const cancelar = limparCacheAoMudarConta(cliente)
    cliente.setQueryData(["perfil"], { nome: "Conta antiga" })
    cancelar()

    avisarMudancaDeSessao()

    expect(cliente.getQueryData(["perfil"])).toEqual({ nome: "Conta antiga" })
  })

  it("entrar com código relê a sessão ativa e descarta o cache anterior", async () => {
    vi.stubGlobal("window", new EventTarget())
    fetchFalso.mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ autenticado: true }),
    })
    const cliente = new QueryClient()
    limparCacheAoMudarConta(cliente)
    let atual: Sessao = { estado: "visitante" }
    let consultas = 0
    const observador = new QueryObserver(cliente, {
      queryKey: CHAVE_DA_SESSAO,
      queryFn: async () => {
        consultas += 1
        return atual
      },
      retry: false,
    })
    const cancelar = observador.subscribe(() => {})
    await vi.waitFor(() => expect(observador.getCurrentResult().data).toEqual(atual))
    cliente.setQueryData(["perfil"], { nome: "Conta anterior" })
    atual = { estado: "conta", escopo: "conta-a", nivel: 1 }

    await expect(verificarCodigo("pessoa@example.invalid", "123456")).resolves.toEqual({
      estado: "autenticado",
    })

    await vi.waitFor(() => expect(observador.getCurrentResult().data).toEqual(atual))
    expect(consultas).toBe(2)
    expect(cliente.getQueryData(["perfil"])).toBeUndefined()
    cancelar()
  })

  it("entrar com código avisa a troca de conta", async () => {
    vi.stubGlobal("window", new EventTarget())
    fetchFalso.mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ autenticado: true }),
    })
    const evento = vi.fn()
    window.addEventListener(AVISO_DE_TROCA_DE_CONTA, evento)
    await expect(verificarCodigo("pessoa@example.invalid", "123456")).resolves.toEqual({
      estado: "autenticado",
    })
    expect(evento).toHaveBeenCalledTimes(1)
  })

  it("sair da conta relê a sessão ativa e limpa o cache anterior", async () => {
    fetchFalso.mockResolvedValue({ status: 200, ok: true, json: async () => ({ ok: true }) })
    const cliente = new QueryClient()
    let atual: Sessao = { estado: "conta", escopo: "conta-a", nivel: 2 }
    let consultas = 0
    const observador = new QueryObserver(cliente, {
      queryKey: CHAVE_DA_SESSAO,
      queryFn: async () => {
        consultas += 1
        return atual
      },
      retry: false,
    })
    const cancelar = observador.subscribe(() => {})
    await vi.waitFor(() => expect(observador.getCurrentResult().data).toEqual(atual))
    cliente.setQueryData(["perfil"], { nome: "Conta anterior" })
    atual = { estado: "visitante" }

    await sairDaContaNoApp(cliente)

    expect(cliente.getQueryData(["perfil"])).toBeUndefined()
    await vi.waitFor(() => expect(observador.getCurrentResult().data).toEqual(atual))
    expect(consultas).toBe(2)
    expect(String((fetchFalso.mock.calls[0] as [string])[0])).toBe("/api/app/voce/sair")
    cancelar()
  })

  it("falha ao sair sobe o erro e só invalida a sessão lida, sem derrubá-la", async () => {
    fetchFalso.mockRejectedValue(new Error("offline"))
    const cliente = new QueryClient()
    const sessaoDaConta: Sessao = { estado: "conta", escopo: "conta-a", nivel: 2 }
    let consultas = 0
    const portao: { liberar: (() => void) | null } = { liberar: null }
    const observador = new QueryObserver(cliente, {
      queryKey: CHAVE_DA_SESSAO,
      queryFn: async () => {
        consultas += 1
        if (consultas === 2) {
          await new Promise<void>((resolve) => {
            portao.liberar = resolve
          })
        }
        return sessaoDaConta
      },
      retry: false,
    })
    const cancelar = observador.subscribe(() => {})
    await vi.waitFor(() => expect(observador.getCurrentResult().data).toEqual(sessaoDaConta))
    expect(consultas).toBe(1)

    await expect(sairDaContaNoApp(cliente)).rejects.toBeDefined()
    expect(observador.getCurrentResult().data).toEqual(sessaoDaConta)
    await vi.waitFor(() => expect(portao.liberar).not.toBeNull())
    expect(observador.getCurrentResult().data).toEqual(sessaoDaConta)
    portao.liberar?.()
    await vi.waitFor(() => expect(consultas).toBe(2))
    expect(observador.getCurrentResult().data).toEqual(sessaoDaConta)
    expect(observador.getCurrentResult().isError).toBe(false)
    cancelar()
  })

  it("se a releitura após falha ao sair também falhar, a sessão lida continua na tela", async () => {
    fetchFalso.mockRejectedValue(new Error("offline"))
    const cliente = new QueryClient()
    const sessaoDaConta: Sessao = { estado: "conta", escopo: "conta-a", nivel: 2 }
    let consultas = 0
    const observador = new QueryObserver(cliente, {
      queryKey: CHAVE_DA_SESSAO,
      queryFn: async () => {
        consultas += 1
        if (consultas === 1) return sessaoDaConta
        throw new FalhaDaEntrada("rede", 0)
      },
      retry: false,
    })
    const cancelar = observador.subscribe(() => {})
    await vi.waitFor(() => expect(observador.getCurrentResult().data).toEqual(sessaoDaConta))

    await expect(sairDaContaNoApp(cliente)).rejects.toBeDefined()
    await vi.waitFor(() => expect(observador.getCurrentResult().isError).toBe(true))
    const resultado = observador.getCurrentResult()
    expect(resultado.data).toEqual(sessaoDaConta)
    expect(falhaDaSessaoSemDado(resultado)).toBe(false)
    cancelar()
  })
})
