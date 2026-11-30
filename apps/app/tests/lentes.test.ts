import { describe, expect, it } from "vitest"
import { LENTE_PADRAO, lenteEfetiva, lerLente, opcoesDeLente } from "@/lib/lentes"

/**
 * As lentes do Início e da Comunidade (V1-002, ADR-20261130). Cidade é o padrão;
 * Bairro existe só para quem tem bairro no perfil. Vila não é lente: não há dado.
 */

describe("lerLente", () => {
  it("aceita só as duas lentes exatas", () => {
    expect(lerLente("cidade")).toBe("cidade")
    expect(lerLente("bairro")).toBe("bairro")
  })

  it("recusa Vila, caixa alta, vazio e ausência (negativos)", () => {
    expect(lerLente("vila")).toBeNull()
    expect(lerLente("BAIRRO")).toBeNull()
    expect(lerLente(" bairro")).toBeNull()
    expect(lerLente("")).toBeNull()
    expect(lerLente(undefined)).toBeNull()
    expect(lerLente(["bairro"])).toBeNull()
  })

  it("o padrão é a cidade do perfil", () => {
    expect(LENTE_PADRAO).toBe("cidade")
  })
})

describe("lenteEfetiva", () => {
  it("mantém Bairro quando o membro tem bairro no perfil", () => {
    expect(lenteEfetiva("bairro", "Centro")).toBe("bairro")
  })

  it("sem bairro no perfil, Bairro cai em cidade (negativo)", () => {
    expect(lenteEfetiva("bairro", null)).toBe("cidade")
    expect(lenteEfetiva("bairro", "   ")).toBe("cidade")
  })

  it("Cidade é sempre Cidade", () => {
    expect(lenteEfetiva("cidade", "Centro")).toBe("cidade")
    expect(lenteEfetiva("cidade", null)).toBe("cidade")
  })
})

describe("opcoesDeLente", () => {
  it("com bairro no perfil, oferece Cidade e Bairro nessa ordem", () => {
    expect(opcoesDeLente("Centro").map((opcao) => opcao.id)).toEqual(["cidade", "bairro"])
  })

  it("sem bairro no perfil, a opção Bairro some e sobra só Cidade (negativo)", () => {
    expect(opcoesDeLente(null).map((opcao) => opcao.id)).toEqual(["cidade"])
    expect(opcoesDeLente("").map((opcao) => opcao.id)).toEqual(["cidade"])
  })

  it("nenhum rótulo cita Vila", () => {
    const rotulos = [...opcoesDeLente("Centro"), ...opcoesDeLente(null)].map((o) => o.rotulo)
    expect(rotulos.join(" ").toLocaleLowerCase("pt-BR")).not.toContain("vila")
  })
})
