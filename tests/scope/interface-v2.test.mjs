import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

// TRAVA — interface V2 só pelos primitivos de apps/app/src/ui.
// Fora de src/ui: nada de elemento de controle cru, nada de Base UI ou ícone
// direto, nada de style inline, e CSS só na base global. Dentro de src/ui:
// sem `outline: none` e sem `transition: all`.

const root = join(import.meta.dirname, "..", "..")
const UI = "apps/app/src/ui/"
const CSS_PERMITIDO = new Set(["apps/app/src/base.css", "apps/app/src/ui/ui.css"])

const ELEMENTO_CRU = /<(button|input|textarea|select|img|a)(?=[\s>/])/g
const IMPORT_RESTRITO =
  /from\s+["'](@base-ui\/react[^"']*|@material-symbols\/[^"']*|[^"']*\/ui\/(?:icones|_primitivos)\/[^"']*)["']/g
const STYLE_INLINE = /\sstyle=\{\{/g
const CSS_PROIBIDO = /(?:outline\s*:\s*(?:none|0)\b|transition\s*:\s*all\b)/g

function analisar(arquivos) {
  const erros = []
  for (const { arquivo, texto } of arquivos) {
    const dentroDaUi = arquivo.startsWith(UI)
    if (arquivo.endsWith(".css")) {
      if (!CSS_PERMITIDO.has(arquivo))
        erros.push(`${arquivo}: CSS novo fora de src/ui/ui.css e src/base.css`)
      for (const m of texto.matchAll(CSS_PROIBIDO)) erros.push(`${arquivo}: "${m[0]}" proibido`)
      continue
    }
    if (dentroDaUi) continue
    for (const m of texto.matchAll(ELEMENTO_CRU))
      erros.push(`${arquivo}: <${m[1]}> cru; use o primitivo de src/ui`)
    for (const m of texto.matchAll(IMPORT_RESTRITO))
      erros.push(`${arquivo}: import de ${m[1]} fora de src/ui`)
    if (STYLE_INLINE.test(texto)) erros.push(`${arquivo}: style inline; use tokens e primitivos`)
    STYLE_INLINE.lastIndex = 0
  }
  return erros
}

function arquivosDoApp() {
  return execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "apps/app/src"],
    {
      cwd: root,
      encoding: "utf8",
    },
  )
    .split("\0")
    .filter((arquivo) => /\.(?:tsx?|css)$/.test(arquivo))
    .map((arquivo) => ({ arquivo, texto: readFileSync(join(root, arquivo), "utf8") }))
}

test("apps/app/src respeita a trava da interface V2", () => {
  const erros = analisar(arquivosDoApp())
  assert.deepEqual(erros, [], `\n${erros.join("\n")}\n`)
})

test("prova: tela com botão cru, Base UI direto, style inline e CSS próprio reprova", () => {
  const erros = analisar([
    {
      arquivo: "apps/app/src/telas/Inicio.tsx",
      texto: '<button onClick={f}>x</button>\n<a href="/x">y</a>',
    },
    { arquivo: "apps/app/src/telas/Menu.tsx", texto: 'import { Menu } from "@base-ui/react/menu"' },
    { arquivo: "apps/app/src/telas/Card.tsx", texto: "<div style={{ padding: 13 }} />" },
    { arquivo: "apps/app/src/telas/inicio.css", texto: ".x { color: var(--bv-ink); }" },
    { arquivo: "apps/app/src/ui/ui.css", texto: ".y { outline: none; transition: all 1s; }" },
  ])
  assert.equal(erros.length, 7, erros.join("\n"))
})

test("prova: dentro de src/ui o primitivo pode usar elemento cru e Base UI", () => {
  const erros = analisar([
    { arquivo: "apps/app/src/ui/Button.tsx", texto: '<button type="button" />' },
    {
      arquivo: "apps/app/src/ui/Sheet.tsx",
      texto: 'import { Dialog } from "@base-ui/react/dialog"',
    },
    {
      arquivo: "apps/app/src/telas/Inicio.tsx",
      texto: 'import { Button } from "@/src/ui"\n<Button>Ok</Button>',
    },
  ])
  assert.deepEqual(erros, [])
})
