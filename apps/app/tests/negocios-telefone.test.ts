import { describe, expect, it } from "vitest"
import { contatoDoNegocio, formatarTelefone } from "@/lib/dados/negocios"

describe("telefone da ficha do negócio", () => {
  it.each([
    ["+5592988887777", "(92) 98888-7777"],
    ["+559232321234", "(92) 3232-1234"],
    ["+558001234567", "0800 123 4567"],
    [null, null],
  ])("exibe %s", (entrada, esperado) => {
    expect(formatarTelefone(entrada)).toBe(esperado)
  })

  it("usa WhatsApp só para celular e disca fixo e 0800", () => {
    expect(contatoDoNegocio("+5592988887777")).toEqual({
      tipo: "whatsapp",
      href: "https://wa.me/5592988887777",
      rotulo: "Chamar no WhatsApp",
    })
    expect(contatoDoNegocio("+559232321234")).toEqual({
      tipo: "ligar",
      href: "tel:+559232321234",
      rotulo: "Ligar para o negócio",
    })
    // 0800 disca sem o +55, como a pessoa digita.
    expect(contatoDoNegocio("+558001234567")).toEqual({
      tipo: "ligar",
      href: "tel:08001234567",
      rotulo: "Ligar para o negócio",
    })
  })

  it("não inventa contato a partir de valor fora do E.164", () => {
    expect(contatoDoNegocio(null)).toBeNull()
    expect(formatarTelefone("92988887777")).toBeNull()
    expect(contatoDoNegocio("+123")).toBeNull()
  })
})
