import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

// TRAVA 2 — catraca do legado.
//
// O HeroUI e o lucide-react ficam congelados SÓ no painel do operador
// (apps/web/app/(admin)/). Fora dele, nenhum arquivo os importa. Dentro dele,
// o número de arquivos que os importam só desce.

const root = join(import.meta.dirname, "..", "..")

const PAINEL = "apps/web/app/(admin)/"
const EXTENSOES = /\.(?:ts|tsx|js|jsx|mjs|css)$/

// TETO: número atual de arquivos do painel que importam o legado.
// A catraca só desce: ao migrar uma tela do painel para o Design System, baixe
// o teto; quando chegar a zero, tire as dependências e esta exceção.
const TETO_PAINEL = 11

// Única exceção nomeada fora do painel: a folha de estilo global serve ao painel.
const EXCECAO_GLOBALS = { arquivo: "apps/web/app/globals.css", linha: '@import "@heroui/styles"' }

const LEGADO = String.raw`(?:@heroui\/[\w.-]+|lucide-react)`
const PADROES_IMPORT = [
  new RegExp(String.raw`\bfrom\s*["'\x60]${LEGADO}(?:\/[^"'\x60]*)?["'\x60]`),
  new RegExp(String.raw`\bimport\s*["'\x60]${LEGADO}(?:\/[^"'\x60]*)?["'\x60]`),
  new RegExp(String.raw`\bimport\s*\(\s*["'\x60]${LEGADO}(?:\/[^"'\x60]*)?["'\x60]\s*\)`),
  new RegExp(String.raw`\brequire\s*\(\s*["'\x60]${LEGADO}(?:\/[^"'\x60]*)?["'\x60]\s*\)`),
  new RegExp(String.raw`@import\s+(?:url\(\s*)?["']${LEGADO}(?:\/[^"']*)?["']`),
]

const importaLegado = (texto) => PADROES_IMPORT.some((padrao) => padrao.test(texto))

/** Remove da globals.css a única linha autorizada antes de procurar o legado. */
const semExcecao = (arquivo, texto) =>
  arquivo === EXCECAO_GLOBALS.arquivo
    ? texto
        .split("\n")
        .filter((linha) => !linha.trim().startsWith(EXCECAO_GLOBALS.linha))
        .join("\n")
    : texto

/** @param {{arquivo: string, texto: string}[]} arquivos */
function classificarLegado(arquivos) {
  const fora = []
  const dentro = []
  for (const { arquivo, texto } of arquivos) {
    if (!EXTENSOES.test(arquivo)) continue
    if (!importaLegado(semExcecao(arquivo, texto))) continue
    if (arquivo.startsWith(PAINEL)) dentro.push(arquivo)
    else fora.push(arquivo)
  }
  return { fora, dentro }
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
    .filter((arquivo) => arquivo && EXTENSOES.test(arquivo) && !arquivo.startsWith("tests/scope/"))
    .filter((arquivo) => existsSync(join(root, arquivo)))
    .map((arquivo) => ({ arquivo, texto: readFileSync(join(root, arquivo), "utf8") }))
}

test("nenhum arquivo fora do painel importa HeroUI ou lucide-react", () => {
  const { fora } = classificarLegado(arquivosDoRepositorio())
  assert.deepEqual(
    fora,
    [],
    `\nHeroUI e lucide-react só existem no painel do operador (${PAINEL}). Reescreva em HTML semântico ou use o Design System Bivaque:\n${fora.join("\n")}\n`,
  )
})

test("o painel não passa do teto de arquivos com o legado", () => {
  const { dentro } = classificarLegado(arquivosDoRepositorio())
  assert.ok(
    dentro.length <= TETO_PAINEL,
    `a catraca só desce: ao migrar uma tela do painel para o Design System, baixe o teto; quando chegar a zero, tire as dependências e esta exceção. Teto ${TETO_PAINEL}, atual ${dentro.length}:\n${dentro.join("\n")}`,
  )
})

test("prova: um arquivo fora do painel que importa @heroui/react reprova", () => {
  const { fora } = classificarLegado([
    { arquivo: "apps/web/app/inicio/page.tsx", texto: 'import { Button } from "@heroui/react"\n' },
  ])
  assert.deepEqual(fora, ["apps/web/app/inicio/page.tsx"])
})

test("prova: lucide-react e import de CSS fora do painel também reprovam", () => {
  const { fora } = classificarLegado([
    { arquivo: "apps/app/src/a.tsx", texto: 'import { Mail } from "lucide-react"\n' },
    { arquivo: "apps/web/app/outra.css", texto: '@import "@heroui/styles";\n' },
    { arquivo: "apps/web/lib/b.ts", texto: 'const m = await import("@heroui/react")\n' },
  ])
  assert.equal(fora.length, 3)
})

test("prova: só a linha @import da globals.css é isenta", () => {
  const isenta = classificarLegado([
    {
      arquivo: EXCECAO_GLOBALS.arquivo,
      texto: '@import "tailwindcss";\n@import "@heroui/styles";\n',
    },
  ])
  assert.deepEqual(isenta.fora, [])
  const naoIsenta = classificarLegado([
    {
      arquivo: EXCECAO_GLOBALS.arquivo,
      texto: '@import "@heroui/styles";\n@import "@heroui/react/outro";\n',
    },
  ])
  assert.deepEqual(naoIsenta.fora, [EXCECAO_GLOBALS.arquivo])
})

test("prova: acima do teto, a catraca reprova", () => {
  const arquivos = Array.from({ length: TETO_PAINEL + 1 }, (_, i) => ({
    arquivo: `${PAINEL}tela-${i}/page.tsx`,
    texto: 'import { Button } from "@heroui/react"\n',
  }))
  assert.ok(classificarLegado(arquivos).dentro.length > TETO_PAINEL)
})

test("prova: citar o nome numa string ou comentário sem importar não conta", () => {
  const { fora, dentro } = classificarLegado([
    {
      arquivo: "apps/web/lib/x.ts",
      texto: '// o legado usa "@heroui/react"\nconst nome = "lucide-react"\n',
    },
  ])
  assert.deepEqual([fora, dentro], [[], []])
})
