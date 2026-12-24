import { AssuntoDaConversaSchema } from "@bivaque/contracts/conversas"
import { describe, expect, it } from "vitest"

describe("assunto da conversa", () => {
  it("aceita título, foto assinada e preço em centavos", () => {
    const entrada = {
      titulo: "Bicicleta aro 29",
      foto: "https://exemplo.invalid/bicicleta.jpg",
      precoCents: 45000,
    }
    expect(AssuntoDaConversaSchema.parse(entrada)).toEqual(entrada)
  })

  it("aceita item sem foto e sem preço (negativo de ausência, não de falha)", () => {
    const entrada = { titulo: "Feira do bairro", foto: null, precoCents: null }
    expect(AssuntoDaConversaSchema.parse(entrada)).toEqual(entrada)
  })

  it.each([
    ["sem título", { foto: null, precoCents: null }],
    ["título vazio", { titulo: "  ", foto: null, precoCents: null }],
    ["foto vazia", { titulo: "X", foto: "", precoCents: null }],
    ["preço negativo", { titulo: "X", foto: null, precoCents: -1 }],
    ["preço fracionado", { titulo: "X", foto: null, precoCents: 1.5 }],
    ["campo a mais", { titulo: "X", foto: null, precoCents: null, endereco: "Rua A" }],
  ])("recusa %s", (_, entrada) => {
    expect(AssuntoDaConversaSchema.safeParse(entrada).success).toBe(false)
  })
})
