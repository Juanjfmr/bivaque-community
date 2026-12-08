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
  it("a regra sem camada fixa 16 px em input (exceto oculto), select e textarea abaixo de 1024 px", () => {
    expect(lerRaiz("src/styles.css")).toMatch(
      /@media \(max-width: 1023\.98px\) \{\s*input:not\(\[type="hidden"\]\),\s*select,\s*textarea \{\s*font-size: 16px;\s*\}/,
    )
  })

  it("o campo base do shadcn não diminui a fonte no tablet (sem md:text-sm)", () => {
    expect(lerRaiz("components/ui/input.tsx")).not.toMatch(/md:text-sm/)
  })
})

describe("base PWA: paisagem, véu e topo", () => {
  it("a página mantém a safe area nas laterais (viewport-fit=cover)", () => {
    const css = lerRaiz("src/styles.css")
    expect(css).toContain("padding-left: max(16px, env(safe-area-inset-left, 0px));")
    expect(css).toContain("padding-right: max(16px, env(safe-area-inset-right, 0px));")
  })

  it("folha e gaveta somam a safe area da borda que encostam", () => {
    const css = lerRaiz("src/styles.css")
    expect(css).toMatch(
      /\[data-sobreposicao\]\[data-formato="folha"\] \{[^}]*env\(safe-area-inset-left/,
    )
    expect(css).toMatch(
      /\[data-sobreposicao\]\[data-formato="gaveta"\] \{[^}]*env\(safe-area-inset-right/,
    )
  })

  it("a gaveta soma a safe area de cima e de baixo também (R2)", () => {
    expect(lerRaiz("src/styles.css")).toMatch(
      /\[data-sobreposicao\]\[data-formato="gaveta"\] \{[^}]*env\(safe-area-inset-top[^}]*env\(safe-area-inset-bottom/,
    )
  })

  it("formulário longo vira tela cheia abaixo de 640 px, com a própria folha rolando", () => {
    expect(lerRaiz("src/styles.css")).toMatch(
      /@media \(max-width: 639\.98px\) \{\s*\[data-sobreposicao\]\[data-formulario="sim"\]\[data-formato="folha"\],\s*\.pc-folha\[data-formulario="sim"\]\[data-modo="folha"\],\s*\[data-formulario="sim"\]:not\(\[data-formato\]\):not\(\[data-modo\]\) \{[^}]*height: 100svh[^}]*overflow-y: auto/,
    )
  })

  it("o Criar marca a folha como formulário e o trecho do formulário não rola abaixo de 640 px (R1)", () => {
    const menu = lerRaiz("src/casca/MenuCriar.tsx")
    expect(menu).toContain("formulario={tipo !== null}")
    expect(menu).toContain('className="mt-3 px-1 pb-2 sm:max-h-[76svh] sm:overflow-y-auto"')
    expect(menu).not.toMatch(/"mt-3 max-h-\[76svh\] overflow-y-auto/)
  })

  it("o Pedir uma indicação é tela cheia abaixo de 640 px (R1)", () => {
    expect(lerRaiz("src/telas/Comunidade.tsx")).toMatch(
      /data-fluxo="perguntar"\s*\n\s*data-formulario="sim"/,
    )
  })

  it("o campo de texto da entrada do negócio fica em 16 px (R3)", () => {
    expect(lerRaiz("src/styles.css")).toMatch(
      /\.entrada-etapa-formulario input:not\(\[type="file"\], \[type="checkbox"\], \[type="radio"\]\) \{\s*min-height: 40px;\s*font-size: 16px;\s*\}/,
    )
  })

  it("o véu da folha usa o token --scrim (e não um preto fixo de 10%)", () => {
    const sheet = lerRaiz("components/ui/sheet.tsx")
    expect(sheet).toContain("bg-(--scrim)")
    expect(sheet).not.toContain("bg-black/10")
  })

  it("o topo das telas (.pc-topo) tem fundo opaco, sem transparência por cima do conteúdo", () => {
    const bloco = lerRaiz("src/pecas/pecas.css").match(/\.pc-topo \{[^}]*\}/)
    expect(bloco?.[0] ?? "").toContain("background: var(--pc-fundo);")
    expect(bloco?.[0] ?? "").not.toContain("color-mix")
  })

  it.each([
    ["src/negocios/FormularioDePedido.tsx", 'id="contato-interesse"\n      formulario'],
    ["src/grupos/CriarGrupo.tsx", 'id="grupo-novo"\n      formulario'],
    ["src/eventos/FormularioDeEncontro.tsx", 'id="folha"\n      formulario'],
  ])("%s marca a folha de formulário para tela cheia abaixo de 640 px", (arquivo, marca) => {
    expect(lerRaiz(arquivo)).toContain(marca)
  })

  it("o diálogo de anúncio de imóvel também é tela cheia abaixo de 640 px", () => {
    expect(lerRaiz("components/bivaque/formulario-imovel.tsx")).toContain('data-formulario="sim"')
  })
})

describe("base PWA: carrossel com touch-action compatível", () => {
  it("o carrossel mobile declara touch-action manipulation", () => {
    const bloco = lerRaiz("src/styles.css").match(/\.bv-grade\.bv-carrossel-mobile \{[^}]*\}/)
    expect(bloco?.[0] ?? "").toContain("touch-action: manipulation;")
  })

  it("a trilha do carrossel declara touch-action manipulation", () => {
    const bloco = lerRaiz("src/pecas/pecas.css").match(/\.pc-carrossel-trilha \{[^}]*\}/)
    expect(bloco?.[0] ?? "").toContain("touch-action: manipulation;")
  })

  it("nenhum arquivo do app declara touch-action de eixo único", () => {
    const culpados = TELAS_E_COMPONENTES.filter((caminho) =>
      /touch-action:\s*pan-y\s*;|touch-action:\s*pan-x\s*;/.test(readFileSync(caminho, "utf8")),
    )
    expect(culpados.map((caminho) => caminho.slice(RAIZ.length))).toEqual([])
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
