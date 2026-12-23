import { QueryClient, QueryObserver } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { lerRecentes, registrarRecente } from "@/src/busca/recentes"
import { guardarRascunhoPerguntar, lerRascunhoPerguntar } from "@/src/perguntas/rascunho"
import {
  avisarMudancaDeSessao,
  avisarSaidaDeConta,
  escopoDaConta,
  limparCacheAoMudarConta,
} from "@/src/sessao/cache"
import { sairDaContaNoApp } from "@/src/sessao/sair"
import { lerSessao } from "@/src/sessao/sessao"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"

const CONTA_A = "a".repeat(32)
const CONTA_B = "b".repeat(32)
const CHAVE_DO_AVISO = "bivaque:aviso-de-sessao"

const fetchFalso = vi.fn()

function responder(conta: string | undefined, extra: { status?: number } = {}) {
  fetchFalso.mockImplementation(async (url: string) => {
    const status = extra.status ?? 200
    const corpo = url.includes("/verification")
      ? { autenticado: true, nivel: 2, status: "verified", membroDaCidade: true }
      : {
          autenticado: true,
          via: "cookie",
          aceite: true,
          ...(conta === undefined ? {} : { conta }),
          progresso: { versao: 3, etapa: "inicio", estado: {} },
        }
    return { status, ok: status < 400, json: async () => corpo }
  })
}

function armazenamento(): Storage {
  const dados = new Map<string, string>()
  return {
    get length() {
      return dados.size
    },
    clear: () => dados.clear(),
    getItem: (chave: string) => dados.get(chave) ?? null,
    key: (indice: number) => [...dados.keys()][indice] ?? null,
    removeItem: (chave: string) => {
      dados.delete(chave)
    },
    setItem: (chave: string, valor: string) => {
      dados.set(chave, valor)
    },
  }
}

class BroadcastFalso {
  static canais = new Map<string, Set<BroadcastFalso>>()
  static mensagens = 0
  private readonly nome: string
  private readonly ouvintes = new Set<(evento: { data: unknown }) => void>()

  constructor(nome: string) {
    this.nome = nome
    const lista = BroadcastFalso.canais.get(nome) ?? new Set<BroadcastFalso>()
    lista.add(this)
    BroadcastFalso.canais.set(nome, lista)
  }

  addEventListener(tipo: string, ouvinte: (evento: { data: unknown }) => void): void {
    if (tipo === "message") this.ouvintes.add(ouvinte)
  }

  removeEventListener(tipo: string, ouvinte: (evento: { data: unknown }) => void): void {
    if (tipo === "message") this.ouvintes.delete(ouvinte)
  }

  postMessage(data: unknown): void {
    BroadcastFalso.mensagens += 1
    for (const outro of BroadcastFalso.canais.get(this.nome) ?? []) {
      if (outro === this) continue
      for (const ouvinte of outro.ouvintes) ouvinte({ data })
    }
  }
}

function janelaComCanal(): EventTarget & { BroadcastChannel: typeof BroadcastFalso } {
  return Object.assign(new EventTarget(), { BroadcastChannel: BroadcastFalso })
}

beforeEach(() => {
  fetchFalso.mockReset()
  vi.stubGlobal("fetch", fetchFalso)
  BroadcastFalso.canais.clear()
  BroadcastFalso.mensagens = 0
  responder(CONTA_A)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("troca de conta pelo servidor", () => {
  it("a sessão fixa o escopo com a chave da conta; a troca limpa o cache antes de devolver a sessão nova", async () => {
    const janela = new EventTarget()
    vi.stubGlobal("window", janela)
    const cliente = new QueryClient()
    limparCacheAoMudarConta(cliente as never, janela as never)

    await expect(lerSessao()).resolves.toMatchObject({ estado: "conta", escopo: CONTA_A, nivel: 2 })
    expect(escopoDaConta()).toBe(CONTA_A)
    cliente.setQueryData(["inicio", CONTA_A, "cidade"], { guardado: "conta A" })

    responder(CONTA_B)
    const sessaoNova = await lerSessao()
    expect(sessaoNova).toMatchObject({ estado: "conta", escopo: CONTA_B, nivel: 2 })
    expect(escopoDaConta()).toBe(CONTA_B)
    expect(cliente.getQueryData(["inicio", CONTA_A, "cidade"])).toBeUndefined()
  })

  it("QueryObserver notifica a troca A para B mesmo com o mesmo nível", async () => {
    const cliente = new QueryClient()
    const observador = new QueryObserver(cliente, {
      queryKey: CHAVE_DA_SESSAO,
      queryFn: lerSessao,
      retry: false,
    })
    const notificacoes: unknown[] = []
    const cancelar = observador.subscribe((resultado) => notificacoes.push(resultado.data))
    await vi.waitFor(() =>
      expect(observador.getCurrentResult().data).toMatchObject({
        estado: "conta",
        escopo: CONTA_A,
        nivel: 2,
      }),
    )

    responder(CONTA_B)
    await cliente.invalidateQueries({ queryKey: CHAVE_DA_SESSAO })
    await vi.waitFor(() =>
      expect(observador.getCurrentResult().data).toMatchObject({
        estado: "conta",
        escopo: CONTA_B,
        nivel: 2,
      }),
    )

    expect(
      notificacoes.some((valor) => (valor as { escopo?: string } | undefined)?.escopo === CONTA_B),
    ).toBe(true)
    cancelar()
  })

  it("campo ausente ou torto vira escopo aleatório em memória, nunca o antigo", async () => {
    const local = armazenamento()
    vi.stubGlobal("window", { localStorage: local })
    await lerSessao()
    expect(escopoDaConta()).toBe(CONTA_A)

    responder(undefined)
    await lerSessao()
    const semChave = escopoDaConta()
    expect(semChave).not.toBe(CONTA_A)
    expect(local.length).toBe(0)

    responder("nao-e-hash")
    await lerSessao()
    const torto = escopoDaConta()
    expect(torto).not.toBe(CONTA_A)
    expect(torto).not.toBe(semChave)
    expect(local.length).toBe(0)
  })

  it("visitante mantém escopo entre releituras, e conta para visitante troca o escopo", async () => {
    const cliente = new QueryClient()
    const janela = new EventTarget()
    limparCacheAoMudarConta(cliente as never, janela as never)
    await lerSessao()
    const daConta = escopoDaConta()

    fetchFalso.mockResolvedValue({
      status: 401,
      ok: false,
      json: async () => ({ autenticado: false }),
    })
    await expect(lerSessao()).resolves.toEqual({ estado: "visitante" })
    const deVisitante = escopoDaConta()
    expect(deVisitante).not.toBe(daConta)
    await expect(lerSessao()).resolves.toEqual({ estado: "visitante" })
    expect(escopoDaConta()).toBe(deVisitante)
  })

  it("sair apaga os recentes daquela conta no aparelho e propaga a saída", async () => {
    const janela = janelaComCanal()
    vi.stubGlobal("window", janela)
    await lerSessao()
    const local = armazenamento()
    // Mesmo sem window.localStorage no stub, o aparelho guarda o recente pelo escopo.
    vi.stubGlobal("window", Object.assign(janela, { localStorage: local }))
    registrarRecente("berço", local, CONTA_A)
    guardarRascunhoPerguntar(CONTA_A, { titulo: "Da conta A", texto: "x", topico: "" }, local)
    guardarRascunhoPerguntar(CONTA_B, { titulo: "Da conta B", texto: "", topico: "" }, local)
    local.setItem(`bivaque:desapego:${CONTA_A}:novo`, "rascunho A")
    local.setItem(`bivaque:desapego:${CONTA_A}:a1`, "rascunho A editado")
    local.setItem(`bivaque:desapego:${CONTA_B}:novo`, "rascunho B")
    expect(lerRecentes(local, CONTA_A)).toEqual(["berço"])

    fetchFalso.mockResolvedValue({ status: 200, ok: true, json: async () => ({ ok: true }) })
    const cliente = new QueryClient()
    await sairDaContaNoApp(cliente)

    expect(lerRecentes(local, CONTA_A)).toEqual([])
    expect(lerRascunhoPerguntar(CONTA_A, local).titulo).toBe("")
    expect(lerRascunhoPerguntar(CONTA_B, local).titulo).toBe("Da conta B")
    expect(local.getItem(`bivaque:desapego:${CONTA_A}:novo`)).toBeNull()
    expect(local.getItem(`bivaque:desapego:${CONTA_A}:a1`)).toBeNull()
    expect(local.getItem(`bivaque:desapego:${CONTA_B}:novo`)).toBe("rascunho B")
    expect(escopoDaConta()).not.toBe(CONTA_A)
  })

  it("recentes da conta nova não aparecem nem depois de trocar de escopo", async () => {
    const local = armazenamento()
    vi.stubGlobal("window", { localStorage: local })
    registrarRecente("sofá", local, CONTA_B)
    await lerSessao()
    expect(escopoDaConta()).toBe(CONTA_A)
    expect(lerRecentes(local, escopoDaConta())).toEqual([])
    responder(CONTA_B)
    await lerSessao()
    expect(lerRecentes(local, escopoDaConta())).toEqual(["sofá"])
  })
})

describe("aviso entre abas e foco", () => {
  it("a aba avisada por BroadcastChannel limpa, suspende e relê a sessão, sem laço de avisos", async () => {
    const janelaA = janelaComCanal()
    const janelaB = janelaComCanal()
    vi.stubGlobal("window", janelaB)
    responder(CONTA_A)
    await lerSessao()

    const clienteB = new QueryClient()
    let consultas = 0
    const observador = new QueryObserver(clienteB, {
      queryKey: CHAVE_DA_SESSAO,
      queryFn: async () => {
        consultas += 1
        return lerSessao()
      },
      retry: false,
    })
    const cancelar = observador.subscribe(() => {})
    await vi.waitFor(() =>
      expect(observador.getCurrentResult().data).toMatchObject({
        estado: "conta",
        nivel: 2,
        escopo: expect.any(String),
      }),
    )
    const antes = consultas
    clienteB.setQueryData(["perfil", CONTA_A], { nome: "Conta A" })
    const cancelarAviso = limparCacheAoMudarConta(clienteB as never, janelaB as never)

    responder(CONTA_B)
    vi.stubGlobal("window", janelaA)
    avisarMudancaDeSessao()

    expect(clienteB.getQueryData(["perfil", CONTA_A])).toBeUndefined()
    expect(observador.getCurrentResult().data).toBeUndefined()
    await vi.waitFor(() =>
      expect(observador.getCurrentResult().data).toMatchObject({
        estado: "conta",
        nivel: 2,
        escopo: expect.any(String),
      }),
    )
    expect(consultas).toBeGreaterThan(antes)
    expect(BroadcastFalso.mensagens).toBe(1)

    cancelar()
    cancelarAviso()
  })

  it("a saída avisada apaga os recentes da conta no aparelho da outra aba", async () => {
    const janelaA = janelaComCanal()
    const janelaB = janelaComCanal()
    const local = armazenamento()
    Object.assign(janelaB, { localStorage: local })
    vi.stubGlobal("window", janelaB)
    await lerSessao()
    registrarRecente("berço", local, CONTA_A)
    guardarRascunhoPerguntar(CONTA_A, { titulo: "Da conta A", texto: "", topico: "" }, local)
    guardarRascunhoPerguntar(CONTA_B, { titulo: "Da conta B", texto: "", topico: "" }, local)
    local.setItem(`bivaque:desapego:${CONTA_A}:novo`, "rascunho A")
    local.setItem(`bivaque:desapego:${CONTA_B}:novo`, "rascunho B")
    const clienteB = new QueryClient()
    const cancelarAviso = limparCacheAoMudarConta(clienteB as never, janelaB as never)

    vi.stubGlobal("window", janelaA)
    avisarSaidaDeConta(CONTA_A)

    expect(lerRecentes(local, CONTA_A)).toEqual([])
    expect(lerRascunhoPerguntar(CONTA_A, local).titulo).toBe("")
    expect(lerRascunhoPerguntar(CONTA_B, local).titulo).toBe("Da conta B")
    expect(local.getItem(`bivaque:desapego:${CONTA_A}:novo`)).toBeNull()
    expect(local.getItem(`bivaque:desapego:${CONTA_B}:novo`)).toBe("rascunho B")
    cancelarAviso()
  })

  it("sem BroadcastChannel, o evento storage leva o aviso para a outra aba", async () => {
    const armazenado: Record<string, string> = {}
    const janelaA = Object.assign(new EventTarget(), {
      localStorage: {
        setItem: (chave: string, valor: string) => {
          armazenado[chave] = valor
        },
      },
    })
    const janelaB = new EventTarget()
    vi.stubGlobal("window", janelaA)
    const clienteB = new QueryClient()
    clienteB.setQueryData(["perfil"], { nome: "Conta A" })
    const cancelarAviso = limparCacheAoMudarConta(clienteB as never, janelaB as never)

    avisarMudancaDeSessao()
    expect(armazenado[CHAVE_DO_AVISO]).toBeDefined()
    const evento = Object.assign(new Event("storage"), {
      key: CHAVE_DO_AVISO,
      newValue: armazenado[CHAVE_DO_AVISO],
    })
    janelaB.dispatchEvent(evento)

    expect(clienteB.getQueryData(["perfil"])).toBeUndefined()
    cancelarAviso()
  })

  it("voltar o foco à aba relê a sessão", async () => {
    const janela = new EventTarget()
    vi.stubGlobal("window", janela)
    const cliente = new QueryClient()
    let consultas = 0
    const observador = new QueryObserver(cliente, {
      queryKey: CHAVE_DA_SESSAO,
      queryFn: async () => {
        consultas += 1
        return lerSessao()
      },
      retry: false,
    })
    const cancelar = observador.subscribe(() => {})
    const cancelarAviso = limparCacheAoMudarConta(cliente as never, janela as never)
    await vi.waitFor(() =>
      expect(observador.getCurrentResult().data).toMatchObject({
        estado: "conta",
        nivel: 2,
        escopo: expect.any(String),
      }),
    )
    expect(consultas).toBe(1)

    janela.dispatchEvent(new Event("focus"))
    await vi.waitFor(() => expect(consultas).toBe(2))

    cancelar()
    cancelarAviso()
  })
})
