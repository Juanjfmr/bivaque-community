import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaEntrada, verificarCodigo } from "../src/entrada/servidor"
import {
  AVISO_DE_TROCA_DE_CONTA,
  avisarMudancaDeSessao,
  limparCacheAoMudarConta,
} from "../src/sessao/cache"
import { sairDaContaNoApp } from "../src/sessao/sair"
import { lerSessao } from "../src/sessao/sessao"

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
  it("sem sessão é visitante e nem consulta a verificação", async () => {
    responderPorRota({ progress: { status: 401, corpo: { autenticado: false } } })
    await expect(lerSessao()).resolves.toEqual({ estado: "visitante" })
    expect(fetchFalso).toHaveBeenCalledTimes(1)
    expect(String((fetchFalso.mock.calls[0] as [string])[0])).toBe("/api/app/entry/progress")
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
    await expect(lerSessao()).resolves.toEqual({ estado: "conta", nivel: 1 })
  })

  it("etapa final com nível 2 é conta confirmada", async () => {
    responderPorRota({
      progress: { status: 200, corpo: progresso("inicio") },
      verification: {
        status: 200,
        corpo: { autenticado: true, nivel: 2, status: "verified", membroDaCidade: true },
      },
    })
    await expect(lerSessao()).resolves.toEqual({ estado: "conta", nivel: 2 })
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

describe("cache do Query ao trocar de conta", () => {
  it("o aviso de troca de conta limpa o cache", () => {
    vi.stubGlobal("window", new EventTarget())
    const clear = vi.fn()
    const cancelar = limparCacheAoMudarConta({ clear })
    avisarMudancaDeSessao()
    expect(clear).toHaveBeenCalledTimes(1)
    cancelar()
    avisarMudancaDeSessao()
    expect(clear).toHaveBeenCalledTimes(1)
  })

  it("entrar com código avisa a troca de conta", async () => {
    vi.stubGlobal("window", new EventTarget())
    fetchFalso.mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ autenticado: true }),
    })
    const clear = vi.fn()
    limparCacheAoMudarConta({ clear })
    await expect(verificarCodigo("pessoa@example.invalid", "123456")).resolves.toEqual({
      estado: "autenticado",
    })
    expect(clear).toHaveBeenCalledTimes(1)
  })

  it("sair da conta limpa o cache e avisa a troca", async () => {
    fetchFalso.mockResolvedValue({ status: 200, ok: true, json: async () => ({ ok: true }) })
    const eventos: string[] = []
    vi.stubGlobal("window", {
      dispatchEvent: (evento: Event) => {
        eventos.push(evento.type)
        return true
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
    const clear = vi.fn()
    await sairDaContaNoApp({ clear })
    expect(clear).toHaveBeenCalledTimes(1)
    expect(eventos).toEqual([AVISO_DE_TROCA_DE_CONTA])
    expect(String((fetchFalso.mock.calls[0] as [string])[0])).toBe("/api/app/voce/sair")
  })

  it("mesmo sem rede, sair limpa o cache local", async () => {
    fetchFalso.mockRejectedValue(new Error("offline"))
    const eventos: string[] = []
    vi.stubGlobal("window", {
      dispatchEvent: (evento: Event) => {
        eventos.push(evento.type)
        return true
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
    const clear = vi.fn()
    await expect(sairDaContaNoApp({ clear })).rejects.toBeDefined()
    expect(clear).toHaveBeenCalledTimes(1)
    expect(eventos).toEqual([AVISO_DE_TROCA_DE_CONTA])
  })
})
