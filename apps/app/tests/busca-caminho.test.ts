import { describe, expect, it } from "vitest"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { caminhoDaBusca } from "@/src/busca/termo-url"

describe("caminho da Busca", () => {
  it("usa o caminho do catálogo e leva o termo aceito em q", () => {
    const base = caminhoComParametros("busca")
    expect(base).toBe("/busca")
    expect(caminhoDaBusca("Berço")).toBe("/busca?q=Ber%C3%A7o")
    expect(caminhoDaBusca("  ipiranga ")).toBe("/busca?q=ipiranga")
  })

  it("sem termo aceito abre a Busca vazia, sem q (negativo)", () => {
    expect(caminhoDaBusca("")).toBe("/busca")
    expect(caminhoDaBusca("a")).toBe("/busca")
    expect(caminhoDaBusca("?!")).toBe("/busca")
    expect(caminhoDaBusca("a".repeat(101))).toBe("/busca")
  })
})
