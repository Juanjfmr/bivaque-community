import { describe, expect, it } from "vitest"
import { apagarRecente, lerRecentes, limparRecentes, registrarRecente } from "@/src/busca/recentes"

function armazenamento(inicial: Record<string, string> = {}): Storage {
  const dados = new Map(Object.entries(inicial))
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

describe("recentes por conta", () => {
  it("a conta nova do mesmo aparelho não lê as buscas da anterior", () => {
    const local = armazenamento()
    registrarRecente("berço", local, "conta-a")
    expect(lerRecentes(local, "conta-a")).toEqual(["berço"])
    expect(lerRecentes(local, "conta-b")).toEqual([])
    expect(lerRecentes(local, "")).toEqual([])
  })

  it("apagar remove só o termo pedido, sem diferenciar caixa nem acento", () => {
    const local = armazenamento()
    registrarRecente("Berço", local, "conta-a")
    registrarRecente("mudança", local, "conta-a")
    expect(apagarRecente("berço", local, "conta-a")).toEqual(["mudança"])
    expect(lerRecentes(local, "conta-a")).toEqual(["mudança"])
    expect(apagarRecente("inexistente", local, "conta-a")).toEqual(["mudança"])
  })

  it("limpar apaga os recentes da conta e não toca os da outra", () => {
    const local = armazenamento()
    registrarRecente("berço", local, "conta-a")
    registrarRecente("sofá", local, "conta-b")
    limparRecentes(local, "conta-a")
    expect(lerRecentes(local, "conta-a")).toEqual([])
    expect(lerRecentes(local, "conta-b")).toEqual(["sofá"])
  })

  it("aparelho sem armazenamento não quebra apagar nem limpar (negativo)", () => {
    expect(apagarRecente("berço", null, "conta-a")).toEqual([])
    expect(() => limparRecentes(null, "conta-a")).not.toThrow()
  })
})
