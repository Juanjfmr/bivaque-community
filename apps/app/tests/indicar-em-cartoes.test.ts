import { describe, expect, it } from "vitest"
import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { rotaPorNome } from "@/lib/navegacao/rotas"
import { NOMES_DAS_33 } from "@/lib/navegacao/rotas-do-inventario"
import { direcaoDoGesto } from "@/src/ds"
import { abaDoCaminho } from "@/src/navegacao/abas"
import { candidatosParaIndicar } from "@/src/negocios/para-indicar"

const negocio = (id: string, extra: Partial<ResumoDoNegocio> = {}): ResumoDoNegocio => ({
  id,
  nome: id,
  categoria: "pets",
  categoriaNome: "Pets",
  descricao: null,
  reivindicado: false,
  indicacoes: 0,
  ...extra,
})

describe("indicar em cartões", () => {
  it("salvos, com foto e o resto; quem já foi indicado não volta", () => {
    const lista = [
      negocio("resto", { indicacoes: 9 }),
      negocio("foto", { foto: "https://x" }),
      negocio("salvo", { salvo: true }),
      negocio("indicado", { salvo: true }),
    ]
    const ids = candidatosParaIndicar(lista, new Set(["indicado"])).map(({ id }) => id)
    expect(ids).toEqual(["salvo", "foto", "resto"])
  })

  it("o gesto decide pela posição e pelo embalo; no meio, volta", () => {
    expect(direcaoDoGesto(150, 0, 300)).toBe("indicar")
    expect(direcaoDoGesto(-150, 0, 300)).toBe("pular")
    expect(direcaoDoGesto(40, 600, 300)).toBe("indicar")
    expect(direcaoDoGesto(-40, -600, 300)).toBe("pular")
    expect(direcaoDoGesto(60, 0, 300)).toBeNull()
    expect(direcaoDoGesto(150, -600, 300)).toBeNull()
  })

  it("a rota mora em Negócios e fica fora do inventário antigo", () => {
    expect(rotaPorNome("indicar")?.caminho).toBe("/indicar")
    expect(abaDoCaminho("/indicar")).toBe("mercado")
    expect(NOMES_DAS_33).not.toContain("indicar")
  })
})
