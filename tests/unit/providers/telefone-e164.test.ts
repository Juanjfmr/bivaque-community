import { telefoneE164, telefoneE164Valido } from "@bivaque/domain"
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
    expect(() => telefoneE164("nao e telefone")).toThrow("Telefone inválido")
  })

  it.each(["+442071234567", "12125551234", "9888877777", "(92) 7777-7777", "(01) 98888-7777"])(
    "recusa número implausível %s, como o banco",
    (entrada) => {
      expect(telefoneE164Valido(entrada)).toBe(false)
    },
  )

  it("aceita só máscara sem dígito como ausência de número", () => {
    expect(telefoneE164("( ) -")).toBeNull()
  })
})
