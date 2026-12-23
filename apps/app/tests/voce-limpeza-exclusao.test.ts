import { QueryClient } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const plataforma = vi.hoisted(() => ({ nativa: false }))
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => plataforma.nativa },
}))
const cofre = vi.hoisted(() => ({
  apagarRenovacao: vi.fn(async () => undefined),
  apagarPkce: vi.fn(async () => undefined),
}))
vi.mock("@/lib/nativo/cofre", () => ({
  apagarRenovacao: cofre.apagarRenovacao,
  apagarPkce: cofre.apagarPkce,
}))

import { lerRecentes, registrarRecente } from "@/src/busca/recentes"
import { guardarRascunhoPerguntar, lerRascunhoPerguntar } from "@/src/perguntas/rascunho"
import { escopoDaConta, fixarEscopoDaConta } from "@/src/sessao/cache"
import { limparAparelhoDepoisDaExclusao } from "@/src/voce/limpeza-da-exclusao"
import { guardarRascunhoDoPerfil, lerRascunhoDoPerfil } from "@/src/voce/rascunho-perfil"

const CONTA = "a".repeat(32)

function armazenamento(): Storage {
  const dados = new Map<string, string>()
  return {
    get length() {
      return dados.size
    },
    clear: () => dados.clear(),
    getItem: (chave: string) => dados.get(chave) ?? null,
    key: (indice: number) => [...dados.keys()][indice] ?? null,
    removeItem: (chave: string) => dados.delete(chave),
    setItem: (chave: string, valor: string) => dados.set(chave, valor),
  }
}

beforeEach(() => {
  plataforma.nativa = false
  cofre.apagarRenovacao.mockClear()
  cofre.apagarPkce.mockClear()
  fixarEscopoDaConta(CONTA)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("limpeza depois da exclusão registrada", () => {
  it("apaga rascunhos, recentes e cache, sem perder o comprovante que é estado da tela", async () => {
    const local = armazenamento()
    vi.stubGlobal("window", { localStorage: local, addEventListener: () => {} })
    registrarRecente("berço", local, CONTA)
    guardarRascunhoPerguntar(CONTA, { titulo: "Da conta", texto: "x", topico: "" }, local)
    local.setItem(`bivaque:desapego:${CONTA}:novo`, "rascunho")
    guardarRascunhoDoPerfil(CONTA, { nome: "Ana", bio: "texto" })
    const cliente = new QueryClient()
    cliente.setQueryData(["voce", CONTA, "perfil"], { nome: "Ana" })

    await limparAparelhoDepoisDaExclusao(CONTA, cliente)

    expect(lerRecentes(local, CONTA)).toEqual([])
    expect(lerRascunhoPerguntar(CONTA, local).titulo).toBe("")
    expect(local.getItem(`bivaque:desapego:${CONTA}:novo`)).toBeNull()
    expect(lerRascunhoDoPerfil(CONTA)).toBeUndefined()
    expect(cliente.getQueryData(["voce", CONTA, "perfil"])).toBeUndefined()
    expect(escopoDaConta()).not.toBe(CONTA)
    expect(cofre.apagarRenovacao).not.toHaveBeenCalled()
    expect(cofre.apagarPkce).not.toHaveBeenCalled()
  })

  it("no aparelho, apaga também o cofre", async () => {
    plataforma.nativa = true
    vi.stubGlobal("window", { localStorage: armazenamento(), addEventListener: () => {} })
    await limparAparelhoDepoisDaExclusao(CONTA, new QueryClient())
    expect(cofre.apagarRenovacao).toHaveBeenCalledTimes(1)
    expect(cofre.apagarPkce).toHaveBeenCalledTimes(1)
  })
})
