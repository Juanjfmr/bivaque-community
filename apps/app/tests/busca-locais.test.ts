import { describe, expect, it } from "vitest"
import type { LugarDaFicha, LugarDaLista } from "@/lib/dados/lugares"
import {
  contagemDoBloco,
  fontesDosLugares,
  lugaresAntesDosNegocios,
  mapaDoLugar,
  ondeFica,
  resumoDoLugar,
  telefoneDoLugar,
  termosDaBusca,
} from "@/src/busca/locais"

function lugar(partes: Partial<LugarDaLista> = {}): LugarDaLista {
  return {
    id: "l1",
    area: "health",
    nome: "Clínica Exemplo",
    tipo: "Clínica",
    faz: ["Clínico geral", "Pediatra", "Cardiologista"],
    bairro: "Centro",
    sus: false,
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

  it("o que foi escolhido no filtro vem primeiro", () => {
    expect(resumoDoLugar(lugar(), "pediatria", "Cardiologista")).toBe(
      "Cardiologista, Clínico geral e mais 1",
    )
    expect(resumoDoLugar(lugar(), "pediatria", "Dentista")).toBe("Pediatra, Clínico geral e mais 1")
  })

  it("lugares vêm antes quando respondem à pergunta, e só então (negativo)", () => {
    const porTipo = { quantos: 5, porTipo: true }
    const soNoNome = { quantos: 5, porTipo: false }
    expect(lugaresAntesDosNegocios("pediatra", porTipo, 1)).toBe(true)
    expect(lugaresAntesDosNegocios("creche", soNoNome, 9)).toBe(true)
    expect(lugaresAntesDosNegocios("bolo", soNoNome, 1)).toBe(false)
    expect(lugaresAntesDosNegocios("pediatra", porTipo, 6)).toBe(false)
    expect(lugaresAntesDosNegocios("creche", { quantos: 0, porTipo: false }, 0)).toBe(false)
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

describe("onde fica o lugar", () => {
  const ficha = (partes: Partial<LugarDaFicha> = {}): LugarDaFicha => ({
    ...lugar(),
    endereco: "Rua Inventada, 10",
    telefone: null,
    publica: false,
    data: "2026-12-22",
    ...partes,
  })

  it("junta endereço, bairro e cidade e procura no Maps pelo nome, sem coordenada", () => {
    expect(ondeFica(ficha(), "Manaus")).toBe("Rua Inventada, 10, Centro, Manaus")
    const link = new URL(mapaDoLugar(ficha({ nome: "Clínica A & B" }), "Manaus") ?? "")
    expect(link.origin + link.pathname).toBe("https://www.google.com/maps/search/")
    expect([...link.searchParams]).toEqual([
      ["api", "1"],
      ["query", "Clínica A & B, Rua Inventada, 10, Centro, Manaus"],
    ])
  })

  it("sem endereço fica só o bairro e não há Maps (negativo)", () => {
    expect(ondeFica(ficha({ endereco: null }), "Manaus")).toBe("Centro, Manaus")
    expect(mapaDoLugar(ficha({ endereco: null }), "Manaus")).toBeNull()
  })
})
