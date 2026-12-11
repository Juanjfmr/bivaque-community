import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

// TRAVA 3 — fonte única de aparência.
//
// Cor, fonte e raio de borda vêm dos tokens do Design System (packages/tokens).
// Valor visual solto em CSS ou TSX reprova. O legado que existe hoje fica numa
// lista de exceção por arquivo, com a CONTAGEM atual: a contagem só pode cair,
// e arquivo novo com valor solto reprova.

const root = join(import.meta.dirname, "..", "..")

const EM_ESCOPO = /^apps\/.+\.(?:css|tsx?)$/
const FORA_DE_ESCOPO = /(?:^|\/)(?:node_modules|\.next|dist|build|out|coverage)\//

// Legado congelado: arquivo -> número de ocorrências hoje. Só desce.
// Ao migrar o arquivo para os tokens, baixe a contagem; ao zerar, apague a linha.
const EXCECOES = {
  "apps/web/app/(admin)/operator-theme.css": 33,
  "apps/web/app/globals.css": 9,
  "apps/web/app/layout.tsx": 1,
}

const COR_HEX = /#[0-9a-fA-F]{3,8}\b/
const COR_FUNCAO = /\b(?:rgb|rgba|hsl|hsla)\s*\(/i
const COR_TAILWIND_ARBITRARIA =
  /\b(?:bg|text|border(?:-[trblxy])?|ring|ring-offset|fill|stroke|from|to|via|outline|shadow|decoration|divide|accent|caret|placeholder)-\[\s*(?:color:\s*)?(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\()/g
const COR_EM_STYLE =
  /(?:^|[{,\s])(?:[a-zA-Z]*[cC]olor|background|fill|stroke|border|outline|boxShadow|textShadow)\s*:\s*["'\x60][^"'\x60]*#[0-9a-fA-F]{3,8}\b/g

const semComentariosCss = (texto) => texto.replace(/\/\*[\s\S]*?\*\//g, " ")
const semComentariosTs = (texto) =>
  texto.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'\x60\\])\/\/.*$/gm, "$1")

const usaToken = (valor) => /^var\(\s*--/.test(valor.trim())

/** Conta valores visuais soltos de um arquivo. Devolve o número de ocorrências. */
function contarValoresSoltos(arquivo, texto) {
  if (arquivo.endsWith(".css")) {
    let total = 0
    const css = semComentariosCss(texto)
    for (const [, propriedade, valor] of css.matchAll(/([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g)) {
      const prop = propriedade.toLowerCase()
      if (COR_HEX.test(valor) || COR_FUNCAO.test(valor)) total += 1
      else if (prop === "font-family" && !usaToken(valor)) total += 1
      else if (prop === "border-radius" && !usaToken(valor)) {
        if (/\d*\.?\d+px/.test(valor) && !/^\s*0(?:px)?\s*$/.test(valor)) total += 1
      }
    }
    return total
  }
  const codigo = semComentariosTs(texto)
  return (
    (codigo.match(COR_TAILWIND_ARBITRARIA) ?? []).length + (codigo.match(COR_EM_STYLE) ?? []).length
  )
}

/** @param {{arquivo: string, texto: string}[]} arquivos */
function analisarAparencia(arquivos, excecoes = EXCECOES) {
  const erros = []
  const vistos = new Set()
  for (const { arquivo, texto } of arquivos) {
    vistos.add(arquivo)
    const atual = contarValoresSoltos(arquivo, texto)
    const teto = excecoes[arquivo]
    if (teto === undefined) {
      if (atual > 0) {
        erros.push(
          `valor visual solto: use os tokens do Design System (packages/tokens) — ${arquivo} tem ${atual} ocorrência(s) e não está na lista de exceção`,
        )
      }
    } else if (atual > teto) {
      erros.push(
        `valor visual solto: use os tokens do Design System (packages/tokens) — ${arquivo} subiu de ${teto} para ${atual}; a contagem do legado só pode cair`,
      )
    } else if (atual === 0) {
      erros.push(
        `${arquivo} não tem mais valor solto: apague-o da lista de exceção em fonte-unica-de-aparencia.test.mjs`,
      )
    }
  }
  for (const arquivo of Object.keys(excecoes)) {
    if (!vistos.has(arquivo)) {
      erros.push(`${arquivo} saiu do repositório: apague-o da lista de exceção desta trava`)
    }
  }
  return erros
}

function arquivosDoRepositorio() {
  const saida = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  )
  return saida
    .split("\0")
    .filter((arquivo) => arquivo && EM_ESCOPO.test(arquivo) && !FORA_DE_ESCOPO.test(arquivo))
    .filter((arquivo) => existsSync(join(root, arquivo)))
    .map((arquivo) => ({ arquivo, texto: readFileSync(join(root, arquivo), "utf8") }))
}

test("nenhum arquivo de apps/ tem valor visual solto além do legado listado", () => {
  const erros = analisarAparencia(arquivosDoRepositorio())
  assert.deepEqual(erros, [], `\n${erros.join("\n")}\n`)
})

test("prova: CSS com cor literal reprova", () => {
  for (const css of [
    ".a { color: #fff; }",
    ".a { background: rgb(0 0 0); }",
    ".a { color: rgba(0,0,0,.5) }",
    ".a { color: hsl(10 20% 30%); }",
    ".a { color: hsla(10,20%,30%,.5); }",
  ]) {
    assert.equal(contarValoresSoltos("apps/web/x.css", css), 1, css)
  }
  assert.equal(
    analisarAparencia([{ arquivo: "apps/web/novo.css", texto: ".a { color: #fff; }" }], {}).length,
    1,
  )
})

test("prova: font-family e border-radius soltos reprovam; tokens e zero passam", () => {
  assert.equal(contarValoresSoltos("apps/web/x.css", "a { font-family: Arial, sans-serif; }"), 1)
  assert.equal(contarValoresSoltos("apps/web/x.css", "a { border-radius: 8px; }"), 1)
  assert.equal(contarValoresSoltos("apps/web/x.css", "a { font-family: var(--fonte-corpo); }"), 0)
  assert.equal(contarValoresSoltos("apps/web/x.css", "a { border-radius: var(--raio-m); }"), 0)
  assert.equal(contarValoresSoltos("apps/web/x.css", "a { border-radius: 0; }"), 0)
  assert.equal(contarValoresSoltos("apps/web/x.css", "a { color: var(--cor-texto); }"), 0)
})

test("prova: cor arbitrária do Tailwind e hex em style de TSX reprovam", () => {
  assert.equal(
    contarValoresSoltos("apps/web/x.tsx", 'const a = <div className="bg-[#fff] text-[#123456]" />'),
    2,
  )
  assert.equal(
    contarValoresSoltos("apps/web/x.tsx", 'const a = <p style={{ color: "#ff0000" }} />'),
    1,
  )
  assert.equal(
    contarValoresSoltos("apps/web/x.tsx", 'const a = <p className="bg-[var(--x)]" />'),
    0,
  )
  assert.equal(
    contarValoresSoltos("apps/web/x.tsx", "// bg-[#fff] só em comentário\nconst a = 1"),
    0,
  )
})

test("prova: a contagem de um arquivo do legado não pode subir", () => {
  const excecoes = { "apps/web/velho.css": 1 }
  const sobe = [{ arquivo: "apps/web/velho.css", texto: ".a { color: #fff; } .b { color: #000; }" }]
  assert.equal(analisarAparencia(sobe, excecoes).length, 1)
  const igual = [{ arquivo: "apps/web/velho.css", texto: ".a { color: #fff; }" }]
  assert.deepEqual(analisarAparencia(igual, excecoes), [])
})

test("prova: exceção sem ocorrência restante e arquivo que sumiu pedem limpeza da lista", () => {
  const excecoes = { "apps/web/velho.css": 1, "apps/web/sumiu.css": 2 }
  const erros = analisarAparencia(
    [{ arquivo: "apps/web/velho.css", texto: ".a { color: var(--x); }" }],
    excecoes,
  )
  assert.equal(erros.length, 2)
})
