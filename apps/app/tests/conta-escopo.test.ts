import { QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { escopoDaConta, limparCache, trocarEscopoDaConta } from "@/src/sessao/cache"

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

afterEach(() => vi.unstubAllGlobals())

describe("escopo da conta", () => {
  it("continua o mesmo depois de recarregar e muda quando a conta troca", () => {
    const local = armazenamento()
    const primeiro = escopoDaConta(local)
    expect(escopoDaConta(local)).toBe(primeiro)
    trocarEscopoDaConta(local)
    expect(escopoDaConta(local)).not.toBe(primeiro)
  })

  it("sem armazenamento o escopo vive em memória e também troca (negativo)", () => {
    trocarEscopoDaConta(null)
    const primeiro = escopoDaConta(null)
    expect(escopoDaConta(null)).toBe(primeiro)
    trocarEscopoDaConta(null)
    expect(escopoDaConta(null)).not.toBe(primeiro)
  })

  it("limpar o cache na troca de conta troca o escopo usado pelas consultas e recentes", () => {
    const local = armazenamento()
    vi.stubGlobal("window", { localStorage: local })
    const cliente = new QueryClient()
    const antes = escopoDaConta()
    limparCache(cliente)
    expect(escopoDaConta()).not.toBe(antes)
  })
})
