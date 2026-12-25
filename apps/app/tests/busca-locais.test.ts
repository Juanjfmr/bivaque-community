import { describe, expect, it } from "vitest"
import type { LugarDaBusca } from "@/lib/dados/inicio"
import {
  contagemDoBloco,
  fontesDosLugares,
  lugaresAntesDosNegocios,
  resumoDoLugar,
  telefoneDoLugar,
  termosDaBusca,
} from "@/src/busca/locais"

function lugar(partes: Partial<LugarDaBusca> = {}): LugarDaBusca {
  return {
    id: "l1",
    area: "health",
    nome: "Clínica Exemplo",
    tipo: "Clínica",
    faz: ["Clínico geral", "Pediatra", "Cardiologista"],
    bairro: "Centro",
    telefone: null,
    fonte: "Lista pública de teste",
    ...partes,
  }
}

describe("bloco Saúde e escolas", () => {
  it("bloco cheio não promete um total que a API não mandou", () => {
    expect(contagemDoBloco(7)).toBe("7")
    expect(contagemDoBloco(20)).toBe("20+")
  })

  it("tira palavra solta e acento do termo", () => {
    expect(termosDaBusca("Preciso de um pediatra perto")).toEqual(["pediatra"])
    expect(termosDaBusca("Creché à tarde")).toEqual(["creche", "tarde"])
  })

  it("a linha começa pelo que a pessoa procurou", () => {
    expect(resumoDoLugar(lugar(), "pediatria")).toBe("Pediatra, Clínico geral e mais 1")
    expect(resumoDoLugar(lugar({ faz: ["Pediatra"] }), "pediatra")).toBe("Pediatra")
    expect(resumoDoLugar(lugar({ faz: [] }), "pediatra")).toBe("")
  })

  it("lugares vêm antes quando respondem à pergunta, e só então (negativo)", () => {
    expect(lugaresAntesDosNegocios("pediatra", [lugar()], 1)).toBe(true)
    expect(lugaresAntesDosNegocios("creche", [lugar({ area: "school", faz: [] })], 9)).toBe(true)
    expect(lugaresAntesDosNegocios("bolo", [lugar()], 1)).toBe(false)
    expect(lugaresAntesDosNegocios("pediatra", [lugar()], 6)).toBe(false)
    expect(lugaresAntesDosNegocios("creche", [], 0)).toBe(false)
  })

  it("cada fonte aparece uma vez", () => {
    expect(fontesDosLugares([lugar(), lugar(), lugar({ fonte: "Outra lista" })])).toBe(
      "Lista pública de teste; Outra lista",
    )
  })

  it("telefone da base vira link; número curto ou ausente não (negativo)", () => {
    expect(telefoneDoLugar("9232321234")).toEqual({
      visivel: "(92) 3232-1234",
      href: "tel:+559232321234",
    })
    expect(telefoneDoLugar("559232321234")?.href).toBe("tel:+559232321234")
    expect(telefoneDoLugar("32321234")).toEqual({ visivel: "32321234", href: "tel:32321234" })
    expect(telefoneDoLugar("123")).toBeNull()
    expect(telefoneDoLugar(null)).toBeNull()
  })
})
