import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

// TRAVA — interface V2 só pelos componentes de apps/app/src/ds.
// Fora de src/ds: nada de elemento de controle cru, nada de Base UI ou ícone
// direto, nada de style inline, e CSS só na base global. Dentro de src/ds:
// sem `outline: none` e sem `transition: all`.

const root = join(import.meta.dirname, "..", "..")
const DS = "apps/app/src/ds/"
const CSS_PERMITIDO = new Set(["apps/app/src/base.css", "apps/app/src/ds/ds.css"])

const ELEMENTO_CRU = /<(button|input|textarea|select|img|a)(?=[\s>/])/g
const IMPORT_RESTRITO =
  /from\s+["'](@base-ui\/react[^"']*|@material-symbols\/[^"']*|[^"']*\/ds\/(?:icones|_primitivos)\/[^"']*)["']/g
const STYLE_INLINE = /\sstyle=\{\{/g
const CSS_PROIBIDO = /(?:outline\s*:\s*(?:none|0)\b|transition\s*:\s*all\b)/g

function analisar(arquivos) {
  const erros = []
  for (const { arquivo, texto } of arquivos) {
    const dentroDoDs = arquivo.startsWith(DS)
    if (arquivo.endsWith(".css")) {
      if (!CSS_PERMITIDO.has(arquivo))
        erros.push(`${arquivo}: CSS novo fora de src/ds/ds.css e src/base.css`)
      for (const m of texto.matchAll(CSS_PROIBIDO)) erros.push(`${arquivo}: "${m[0]}" proibido`)
      continue
    }
    if (dentroDoDs) continue
    for (const m of texto.matchAll(ELEMENTO_CRU))
      erros.push(`${arquivo}: <${m[1]}> cru; use o componente de src/ds`)
    for (const m of texto.matchAll(IMPORT_RESTRITO))
      erros.push(`${arquivo}: import de ${m[1]} fora de src/ds`)
    if (STYLE_INLINE.test(texto)) erros.push(`${arquivo}: style inline; use tokens e componentes`)
    STYLE_INLINE.lastIndex = 0
  }
  return erros
}

function arquivosDoApp() {
  return (
    execFileSync(
      "git",
      ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "apps/app/src"],
      {
        cwd: root,
        encoding: "utf8",
      },
    )
      .split("\0")
      .filter((arquivo) => /\.(?:tsx?|css)$/.test(arquivo))
      // o índice ainda lista o que foi apagado e não commitado
      .filter((arquivo) => existsSync(join(root, arquivo)))
      .map((arquivo) => ({ arquivo, texto: readFileSync(join(root, arquivo), "utf8") }))
  )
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
    { arquivo: "apps/app/src/ds/ds.css", texto: ".y { outline: none; transition: all 1s; }" },
  ])
  assert.equal(erros.length, 7, erros.join("\n"))
})

test("prova: dentro de src/ds o componente pode usar elemento cru e Base UI", () => {
  const erros = analisar([
    { arquivo: "apps/app/src/ds/componentes/Botao.tsx", texto: '<button type="button" />' },
    {
      arquivo: "apps/app/src/ds/padroes/Folha.tsx",
      texto: 'import { Dialog } from "@base-ui/react/dialog"',
    },
    {
      arquivo: "apps/app/src/telas/Inicio.tsx",
      texto: 'import { Botao } from "@/src/ds"\n<Botao>Ok</Botao>',
    },
  ])
  assert.deepEqual(erros, [])
})
