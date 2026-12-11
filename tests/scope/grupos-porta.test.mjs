import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

const ler = (path) => readFileSync(join(import.meta.dirname, "../..", path), "utf8")
test("porta de grupos usa o cliente único e aceita cancelamento", () => {
  const fonte = ler("apps/app/lib/dados/grupos.ts")
  assert.match(fonte, /api\/cliente/)
  assert.match(fonte, /signal\?: AbortSignal/)
  assert.doesNotMatch(fonte, /dadosDoApp|fetch\(/)
})
