import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { EXPLORAR, rotuloDaCategoria } from "../src/inicio/categorias"

// COLD-001: a grade "Explorar" da Busca tem de oferecer as 12 categorias do enum
// `provider_category` — sem faltar nem sobrar. O enum é lido do tipo gerado, não
// repetido aqui: uma categoria nova no banco sem grupo na tela quebra este teste.
const GERADO = join(import.meta.dirname, "..", "..", "..", "supabase", "database.generated.ts")

function categoriasDoBanco(): string[] {
  const fonte = readFileSync(GERADO, "utf8")
  const bloco = /provider_category: \[([\s\S]*?)\]/.exec(fonte)?.[1] ?? ""
  return [...bloco.matchAll(/"([a-z0-9_]+)"/g)].map((encontrado) => encontrado[1] ?? "")
}

describe("grade Explorar contra o enum provider_category", () => {
  const doBanco = categoriasDoBanco()
  const naGrade = EXPLORAR.flatMap((grupo) => grupo.codigos)

  it("o enum gerado continua com as 12 categorias", () => {
    expect(doBanco).toHaveLength(12)
  })

  it("a grade cobre cada categoria do banco exatamente uma vez", () => {
    expect([...naGrade].sort()).toEqual([...doBanco].sort())
    expect(new Set(naGrade).size).toBe(naGrade.length)
  })

  it("cada categoria do banco tem rótulo próprio na tela", () => {
    for (const codigo of doBanco) expect(rotuloDaCategoria(codigo)).not.toBe(codigo)
  })
})
