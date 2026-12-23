import { expect, it } from "vitest"
import { retornoValido } from "../../../apps/app/src/entrada/retorno"

it("não devolve ao convite de comunidade aposentado", () => {
  const caminho = `/invite/${"a".repeat(64)}`
  expect(retornoValido(caminho)).toBeNull()
  expect(retornoValido(`${caminho}?redirect=https://evil.example`)).toBeNull()
  expect(retornoValido("//evil.example")).toBeNull()
  expect(retornoValido(`/invite/${"a".repeat(63)}z`)).toBeNull()
})
