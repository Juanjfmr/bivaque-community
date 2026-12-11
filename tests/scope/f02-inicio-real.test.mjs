import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

for (const rota of ["inicio", "busca"]) {
  test(`rota ${rota} não usa cliente de serviço`, () => {
    const codigo = readFileSync(`apps/web/app/api/app/${rota}/route.ts`, "utf8")
    assert.doesNotMatch(codigo, /\bclienteDeServicoOuNulo\b/)
  })
}
