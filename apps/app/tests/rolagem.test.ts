import { describe, expect, it } from "vitest"
import { aposMedirRolagem, gestoInterrompeRolagem, rolagemQueCabe } from "@/src/navegacao/rolagem"

describe("rolagem que cabe", () => {
  it("nunca passa do conteúdo nem fica negativa", () => {
    expect(rolagemQueCabe(300, 200, 600)).toBe(0)
    expect(rolagemQueCabe(300, 1200, 600)).toBe(300)
    expect(rolagemQueCabe(-10, 1200, 600)).toBe(0)
  })
})

describe("alvo salvo da rolagem", () => {
  it("com esqueleto curto, guarda o alvo para a próxima medição", () => {
    expect(aposMedirRolagem(300, 200, 600)).toEqual({
      topo: 0,
      alvo: 300,
      restaurando: true,
    })
    expect(aposMedirRolagem(300, 800, 600)).toEqual({
      topo: 200,
      alvo: 300,
      restaurando: true,
    })
  })

  it("quando o conteúdo alcança o alvo, aplica e solta a restauração", () => {
    expect(aposMedirRolagem(300, 1200, 600)).toEqual({
      topo: 300,
      alvo: null,
      restaurando: false,
    })
  })

  it("alvo zero solta na hora; alvo negativo não inventa rolagem (negativo)", () => {
    expect(aposMedirRolagem(0, 100, 600)).toEqual({
      topo: 0,
      alvo: null,
      restaurando: false,
    })
    expect(aposMedirRolagem(-5, 100, 600)).toEqual({
      topo: 0,
      alvo: null,
      restaurando: false,
    })
  })
})

describe("gesto da pessoa", () => {
  it("roda, toque e teclas de rolagem interrompem a restauração", () => {
    expect(gestoInterrompeRolagem("roda")).toBe(true)
    expect(gestoInterrompeRolagem("toque")).toBe(true)
    for (const tecla of ["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "]) {
      expect(gestoInterrompeRolagem("tecla", tecla), tecla).toBe(true)
    }
  })

  it("tecla que não rola não interrompe (negativo)", () => {
    expect(gestoInterrompeRolagem("tecla", "a")).toBe(false)
    expect(gestoInterrompeRolagem("tecla", "Enter")).toBe(false)
    expect(gestoInterrompeRolagem("tecla")).toBe(false)
  })
})
