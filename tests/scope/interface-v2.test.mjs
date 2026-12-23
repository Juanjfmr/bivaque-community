import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

// TRAVA — interface V2 só pelos componentes de apps/app/src/ds.
// Fora de src/ds: nada de elemento de controle cru, nada de Base UI ou ícone
// direto, nada de style inline, e CSS só na base global. Dentro de src/ds:
// sem `outline: none` e sem `transition: all`. Em todo apps/app/src, padding,
// margin, gap e space só na escala do README de packages/tokens.

const root = join(import.meta.dirname, "..", "..")
const DS = "apps/app/src/ds/"
const CSS_PERMITIDO = new Set(["apps/app/src/base.css", "apps/app/src/ds/ds.css"])

const ELEMENTO_CRU = /<(button|input|textarea|select|img|a)(?=[\s>/])/g
const IMPORT_RESTRITO =
  /from\s+["'](@base-ui\/react[^"']*|@material-symbols\/[^"']*|[^"']*\/ds\/(?:icones\.gerados|icones\.svg|(?:icones|_primitivos)\/)[^"']*)["']/g
const STYLE_INLINE = /\sstyle=\{\{/g
const CSS_PROIBIDO = /(?:outline\s*:\s*(?:none|0)\b|transition\s*:\s*all\b)/g

/* 2, 4, 8, 12, 16, 24, 32, 40, 48 e 64 px */
const ESCALA = new Set(["0", "0.5", "1", "2", "3", "4", "6", "8", "10", "12", "16"])
const ESPACO =
  /^(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|scroll-[pm][xytrblse]?)-(.+)$/

/* tira as variantes (`md:`, `data-[x]:`), o `!` e o sinal de menos */
function semVariante(classe) {
  let nivel = 0
  for (let i = classe.length - 1; i >= 0; i--) {
    if (classe[i] === "]" || classe[i] === ")") nivel++
    else if (classe[i] === "[" || classe[i] === "(") nivel--
    else if (classe[i] === ":" && nivel === 0) return classe.slice(i + 1)
  }
  return classe
}

function foraDaEscala(texto) {
  return texto.split(/[\s"'`{}]+/).filter((classe) => {
    const base = semVariante(classe).replace(/^!?-?|!$/g, "")
    const valor = ESPACO.exec(base)?.[1]
    if (valor === undefined || valor === "auto" || valor === "reverse") return false
    /* valor arbitrário ou de variável: só conta feito, área segura ou token */
    if (/^[[(]/.test(valor)) return !/(?:calc|var|env)\(|^\(--/.test(valor)
    return /^(?:[\d.]+|px)$/.test(valor) && !ESCALA.has(valor)
  })
}

/* a vitrine (só de desenvolvimento) tem folha própria: só `@import`, nenhuma regra */
const SO_IMPORTS = "apps/app/src/dev/vitrine.css"
const soImports = (texto) => /^(?:\s|\/\*[\s\S]*?\*\/|@import [^;{]+;)*$/.test(texto)

function analisar(arquivos) {
  const erros = []
  for (const { arquivo, texto } of arquivos) {
    const dentroDoDs = arquivo.startsWith(DS)
    if (arquivo.endsWith(".css")) {
      if (!CSS_PERMITIDO.has(arquivo) && !(arquivo === SO_IMPORTS && soImports(texto)))
        erros.push(`${arquivo}: CSS novo fora de src/ds/ds.css e src/base.css`)
      for (const m of texto.matchAll(CSS_PROIBIDO)) erros.push(`${arquivo}: "${m[0]}" proibido`)
      continue
    }
    for (const classe of foraDaEscala(texto))
      erros.push(`${arquivo}: "${classe}" fora da escala de espaço`)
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

test("prova: a folha da vitrine só pode importar", () => {
  const arquivo = SO_IMPORTS
  assert.deepEqual(analisar([{ arquivo, texto: '/* x */\n@import "../ds/ds.css";\n' }]), [])
  assert.equal(analisar([{ arquivo, texto: ".x { color: red; }" }]).length, 1)
})

test("prova: espaço fora da escala reprova, mesmo com variante, sinal ou colchetes", () => {
  const ruins = "p-1.5 md:px-5 -mt-7 before:gap-3.5 space-y-9 pl-[18px] gap-x-px hover:!mb-2.5"
  const erros = analisar([
    { arquivo: "apps/app/src/ds/componentes/A.tsx", texto: `<div className="${ruins}" />` },
  ])
  assert.equal(erros.length, 8, erros.join("\n"))
})

test("prova: escala, área segura, calc, var e tamanhos passam", () => {
  const bons =
    "p-0.5 -mx-2 gap-16 m-auto space-x-reverse pb-[max(1rem,env(safe-area-inset-bottom))] pl-[calc(3.5rem+0.75rem)] mt-(--folga) h-9 size-5 w-15 -inset-1.5 translate-y-1.5 top-19"
  const erros = analisar([
    { arquivo: "apps/app/src/ds/componentes/B.tsx", texto: `<div className="${bons}" />` },
  ])
  assert.deepEqual(erros, [])
})

test("prova: ícones gerados fora de src/ds reprovam", () => {
  const erros = analisar([
    {
      arquivo: "apps/app/src/telas/Inicio.tsx",
      texto: 'import { NOMES_ICONES } from "../ds/icones.gerados"',
    },
    {
      arquivo: "apps/app/src/telas/Inicio2.tsx",
      texto: 'import sprite from "../ds/icones.svg?url"',
    },
  ])
  assert.equal(erros.length, 2, erros.join("\n"))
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
