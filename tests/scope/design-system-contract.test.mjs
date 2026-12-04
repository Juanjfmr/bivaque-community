import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

const root = join(import.meta.dirname, "..", "..")
const read = (...parts) => readFileSync(join(root, ...parts), "utf8")

test("the design-system decision records independent review as a closing condition", () => {
  const adr = read("docs", "decisions", "ADR-20260901-design-system.md")
  assert.match(adr, /risk: R2/)
  assert.match(adr, /três críticas independentes/i)
  assert.match(adr, /Alternatives considered/)
  assert.match(adr, /Success metric/)
  assert.match(adr, /Reopen condition/)
})

test("the web token stylesheet is generated from the canonical token source", () => {
  const result = spawnSync(process.execPath, ["scripts/tokens/generate.mjs", "--check"], {
    cwd: root,
    encoding: "utf8",
  })
  assert.equal(result.status, 0, result.stderr || result.stdout)
})

// ADR-20261022 (porte visual da landing) e ADR-20261020 (identidade visual e
// tema escuro): a landing pinta a barra do navegador com o par claro/escuro das
// superfícies dela, e não com o verde do adapter nos dois temas. As outras telas
// continuam com o `themeColor` único do layout raiz.
test("a landing pinta a barra do navegador com o par claro e escuro", () => {
  const page = read("apps", "web", "app", "page.tsx")
  const themeColor = page.match(/themeColor:\s*\[[\s\S]*?\n\s*\]/)?.[0] ?? ""

  assert.match(themeColor, /media: "\(prefers-color-scheme: light\)",\s*color: "#F3F5F6"/)
  assert.match(themeColor, /media: "\(prefers-color-scheme: dark\)",\s*color: "#101417"/)
  assert.ok(
    themeColor.indexOf("prefers-color-scheme: light") <
      themeColor.indexOf("prefers-color-scheme: dark"),
    "o par começa no claro e termina no escuro",
  )
  assert.doesNotMatch(page, /themeColor:\s*brandTokens\.color\.accent/)
  assert.doesNotMatch(page, /2f7654/i)
})
