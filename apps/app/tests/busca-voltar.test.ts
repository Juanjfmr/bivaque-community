import { describe, expect, it } from "vitest"
import { destinoDeVoltaDaBusca } from "@/src/navegacao/voltar"

describe("voltar da Busca", () => {
  it("volta à origem guardada pelo Explorar", () => {
    expect(destinoDeVoltaDaBusca("/")).toBe("/")
    expect(destinoDeVoltaDaBusca("/inicio")).toBe("/inicio")
  })

  it("aberta direto pela URL ou com origem externa vai ao Explorar (negativo)", () => {
    expect(destinoDeVoltaDaBusca(undefined)).toBe("/")
    expect(destinoDeVoltaDaBusca(null)).toBe("/")
    expect(destinoDeVoltaDaBusca("https://exemplo.invalid/app")).toBe("/")
    expect(destinoDeVoltaDaBusca("//exemplo.invalid")).toBe("/")
  })
})
