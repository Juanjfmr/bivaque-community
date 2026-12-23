import { describe, expect, it } from "vitest"
import { decidirAcesso, rotaDaGuarda } from "@/src/sessao/guarda"
import type { Sessao } from "@/src/sessao/sessao"

const ID = "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60"
const visitante: Sessao = { estado: "visitante" }
const conta: Sessao = { estado: "conta", escopo: "conta-a", nivel: 1 }

describe("guarda das rotas de Negócios", () => {
  it("a ficha do negócio pertence à aba Negócios", () => {
    expect(rotaDaGuarda("/negocios")).toBe("negocios")
    expect(rotaDaGuarda(`/negocio/${ID}`)).toBe("negocios")
  })

  it("visitante sem conta vê o convite na lista, na ficha e na sugestão", () => {
    for (const caminho of ["/negocios", `/negocio/${ID}`, "/negocios/sugerir"]) {
      expect(decidirAcesso(rotaDaGuarda(caminho), visitante), caminho).toEqual({
        tipo: "convite",
      })
    }
    expect(decidirAcesso("comunidade", visitante)).toEqual({ tipo: "convite" })
  })

  it("conta abre a lista, a ficha e a sugestão", () => {
    for (const caminho of ["/negocios", `/negocio/${ID}`, "/negocios/sugerir"]) {
      expect(decidirAcesso(rotaDaGuarda(caminho), conta), caminho).toEqual({ tipo: "mostrar" })
    }
  })
})
