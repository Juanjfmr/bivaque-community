import { telefoneE164, telefoneE164Valido, telefoneNacional } from "@bivaque/domain"
import { describe, expect, it } from "vitest"

describe("telefone E.164", () => {
  it.each([
    ["(92) 98888-7777", "+5592988887777"],
    ["+55 92 98888-7777", "+5592988887777"],
    ["(92) 3232-1234", "+559232321234"],
    ["0800 123 4567", "+558001234567"],
    ["+55 800 123 4567", "+558001234567"],
    ["092 98888-7777", "+5592988887777"],
    ["", null],
    [null, null],
  ])("normaliza %s", (entrada, esperado) => {
    expect(telefoneE164(entrada)).toBe(esperado)
  })

  it("recusa o que não é telefone brasileiro", () => {
    expect(telefoneE164Valido("123")).toBe(false)
    expect(() => telefoneE164("12")).toThrow("Telefone inválido")
  })

  it("extrai o número nacional para discagem do 0800", () => {
    expect(telefoneNacional("+558001234567")).toBe("8001234567")
    expect(telefoneNacional("+5592988887777")).toBe("92988887777")
  })
})
