import { describe, expect, it } from "vitest"
import { lerRecentes, limparRecentes, registrarRecente } from "@/src/busca/recentes"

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

  it("limpar apaga os recentes da conta e não toca os da outra", () => {
    const local = armazenamento()
    registrarRecente("berço", local, "conta-a")
    registrarRecente("sofá", local, "conta-b")
    limparRecentes(local, "conta-a")
    expect(lerRecentes(local, "conta-a")).toEqual([])
    expect(lerRecentes(local, "conta-b")).toEqual(["sofá"])
  })

  it("aparelho sem armazenamento não quebra ao limpar (negativo)", () => {
    expect(() => limparRecentes(null, "conta-a")).not.toThrow()
  })
})
