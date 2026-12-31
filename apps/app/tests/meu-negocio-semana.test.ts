import { describe, expect, it } from "vitest"
import { daSemana, erroDaSemana, paraSemana } from "../src/meu-negocio/semana"

describe("dias e horas no editor", () => {
  it("vai e volta, e 00:00 de fechar é o fim do dia", () => {
    const horario = {
      1: [
        [480, 720],
        [780, 1440],
      ] as const,
    }
    expect(paraSemana(daSemana(horario))).toEqual(horario)
    expect(paraSemana({})).toBeNull()
  })
  it("aponta o dia com hora faltando ou igual", () => {
    expect(erroDaSemana({ "2": [{ abre: "08:00", fecha: "" }] })).toContain("Terça")
    expect(erroDaSemana({ "2": [{ abre: "08:00", fecha: "08:00" }] })).toContain("Terça")
    expect(erroDaSemana({ "2": [{ abre: "08:00", fecha: "18:00" }] })).toBeNull()
  })
})
