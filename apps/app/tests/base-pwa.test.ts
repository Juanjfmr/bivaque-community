import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// V1-001 (base PWA): contratos de fonte que a leitura do código confere sem navegador.
// O comportamento no navegador (fonte computada, backdrop computado, rolagem) é provado
// no e2e `tests/e2e/base-pwa.spec.ts`.

const RAIZ = join(import.meta.dirname, "..")

function arquivos(pasta: string, extensoes: readonly string[]): string[] {
  const saida: string[] = []
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) {
      if (nome === "node_modules" || nome === "dist") continue
      saida.push(...arquivos(caminho, extensoes))
    } else if (extensoes.some((extensao) => nome.endsWith(extensao))) {
      saida.push(caminho)
    }
  }
  return saida
}

const TELAS_E_COMPONENTES = arquivos(join(RAIZ, "src"), [".css", ".tsx", ".ts"]).concat(
  arquivos(join(RAIZ, "components"), [".css", ".tsx", ".ts"]),
)

function lerRaiz(relativo: string): string {
  return readFileSync(join(RAIZ, relativo), "utf8")
}

describe("base PWA: viewport e recorte do aparelho", () => {
  it("o viewport aceita o recorte (viewport-fit=cover) para a safe area valer", () => {
    expect(lerRaiz("index.html")).toMatch(/name="viewport"[^>]*viewport-fit=cover/)
  })

  it("a barra do topo reserva o inset superior dentro da sua altura", () => {
    expect(lerRaiz("src/styles.css")).toContain(
      "--altura-do-topo: calc(56px + env(safe-area-inset-top, 0px));",
    )
  })

  it("a navegação de baixo respeita as laterais e a base do aparelho", () => {
    const css = lerRaiz("src/styles.css")
    expect(css).toContain("padding-bottom: env(safe-area-inset-bottom);")
    expect(css).toContain("padding-left: env(safe-area-inset-left, 0px);")
    expect(css).toContain("padding-right: env(safe-area-inset-right, 0px);")
  })
})

describe("base PWA: sem backdrop-filter", () => {
  it("nenhum arquivo do app tem backdrop-filter ou backdrop-blur", () => {
    const culpados = TELAS_E_COMPONENTES.filter((caminho) =>
      /backdrop-filter|backdrop-blur/.test(readFileSync(caminho, "utf8")),
    )
    expect(culpados.map((caminho) => caminho.slice(RAIZ.length))).toEqual([])
  })
})

describe("base PWA: alturas de tela em svh", () => {
  it("nenhuma altura de tela usa dvh, vh ou min-h-screen", () => {
    const culpados = TELAS_E_COMPONENTES.filter((caminho) =>
      /dvh|\b\d+vh\b|min-h-screen|h-screen/.test(readFileSync(caminho, "utf8")),
    )
    expect(culpados.map((caminho) => caminho.slice(RAIZ.length))).toEqual([])
  })
})

describe("base PWA: campos com fonte de 16 px", () => {
  it("a regra sem camada fixa 16 px em input (exceto oculto), select e textarea", () => {
    expect(lerRaiz("src/styles.css")).toMatch(
      /input:not\(\[type="hidden"\]\),\s*select,\s*textarea \{\s*font-size: 16px;\s*\}/,
    )
  })

  it("o campo base do shadcn não diminui a fonte no tablet (sem md:text-sm)", () => {
    expect(lerRaiz("components/ui/input.tsx")).not.toMatch(/md:text-sm/)
  })
})

describe("base PWA: rolagem da raiz ligada às telas Início, Comunidade e Mercado", () => {
  it.each([
    ["src/telas/Inicio.tsx", "inicio"],
    ["src/telas/Comunidade.tsx", "comunidade"],
    ["src/telas/Mercado.tsx", "mercado"],
  ])("%s chama o hook com a raiz %s logo depois da restauração da navegação", (arquivo, raiz) => {
    const codigo = lerRaiz(arquivo)
    // A chamada leva a lista (aba, filtro ou tópico): a posição é da lista, não da raiz.
    const chamada = `useRolagemDaRaiz("${raiz}", carga, `
    expect(codigo).toContain(chamada)
    expect(codigo.indexOf("useRolagemEFoco(carga)")).toBeLessThan(codigo.indexOf(chamada))
  })
})
