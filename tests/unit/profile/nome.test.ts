import { describe, expect, it } from "vitest"
import { normalizarNome, validarNome } from "web/lib/profile/nome"

describe("nome de exibição", () => {
  it("aceita nome legítimo e colapsa espaços", () => {
    expect(normalizarNome("  Ana   Maria  ")).toBe("Ana Maria")
    expect(validarNome("Ana Maria")).toBeNull()
  })

  it("recusa curto, longo, CPF e CEP", () => {
    expect(validarNome("A")).toBe("O nome deve ter ao menos 2 caracteres.")
    expect(validarNome("a".repeat(81))).toBe("Use até 80 caracteres no nome.")
    expect(validarNome("Ana 529.982.247-25")).toBe("O nome não pode conter um CPF.")
    expect(validarNome("Ana 69050-000")).toBe("O nome não pode conter um CEP.")
  })
})
