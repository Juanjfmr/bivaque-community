import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

const root = join(import.meta.dirname, "..", "..")
const read = (...parts) => readFileSync(join(root, ...parts), "utf8")

test("o guia define a biblioteca ativa e a migração gradual", () => {
  const guia = read("docs", "GUIA-VISUAL.md")
  assert.match(guia, /`src\/pecas\/` é a biblioteca ativa/)
  assert.match(guia, /migração gradual de `components\/bivaque\/`/)
})

test("the web token stylesheet is generated from the canonical token source", () => {
  const result = spawnSync(process.execPath, ["scripts/tokens/generate.mjs", "--check"], {
    cwd: root,
    encoding: "utf8",
  })
  assert.equal(result.status, 0, result.stderr || result.stdout)
})
