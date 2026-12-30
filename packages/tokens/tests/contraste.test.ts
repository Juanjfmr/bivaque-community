import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// Prova de contraste WCAG 2.x dos pares que o Design System usa.
// Lê tokens.css: mudou a cor, esta prova recalcula.

const css = readFileSync(join(import.meta.dirname, "..", "tokens.css"), "utf8")

function token(nome: string): string {
  const achado = css.match(new RegExp(`--bv-${nome}:\\s*(#[0-9a-f]{6})\\b`, "i"))
  if (!achado?.[1]) throw new Error(`token --bv-${nome} sem hex de 6 dígitos`)
  return achado[1]
}

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m) as [number, number]
  return (x + 0.05) / (y + 0.05)
}

const SUPERFICIES = ["fundo", "superficie", "lona"]

// [frente, fundo, mínimo]: 4,5 para texto, 3 para limite de controle e foco.
const PARES: [string, string, number][] = [
  ...SUPERFICIES.flatMap((fundo): [string, string, number][] => [
    ["texto", fundo, 4.5],
    ["texto-suave", fundo, 4.5],
    ["primaria", fundo, 4.5],
    ["sucesso", fundo, 4.5],
    ["aviso", fundo, 4.5],
    ["perigo", fundo, 4.5],
    ["contorno", fundo, 3],
    ["foco", fundo, 3],
  ]),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n): [string, string, number] => [
    `sobre-nome-${n}`,
    `nome-${n}`,
    4.5,
  ]),
  ["texto", "secundaria", 4.5],
  ["texto-suave", "secundaria", 4.5],
  ["sobre-primaria", "primaria", 4.5],
  ["sobre-secundaria", "secundaria", 4.5],
  ["sucesso", "secundaria", 4.5],
  ["sobre-ceu", "ceu", 4.5],
  ["sobre-noite", "noite", 4.5],
  ["ceu", "noite", 4.5],
  ["sobre-noite", "cena", 4.5],
  ["ipe", "cena", 3], // pétala decorativa da cena sobre o fundo escuro
  ["fundo", "texto", 4.5], // aviso (toast)
  ["ceu", "texto", 4.5], // ação Desfazer do aviso
  ["fundo", "perigo", 4.5], // botão de perigo
  // anel de foco em superfície escura: visor, aviso do alto e toast
  ["foco-escuro", "preto", 3],
  ["foco-escuro", "noite", 3],
  ["foco-escuro", "cena", 3],
  ["foco-escuro", "texto", 3],
]

describe("contraste dos tokens", () => {
  it.each(PARES)("%s sobre %s ≥ %s:1", (frente, fundo, minimo) => {
    expect(contraste(token(frente), token(fundo))).toBeGreaterThanOrEqual(minimo)
  })

  it("prova: o anel de foco claro não serve no fundo claro, nem o escuro no preto", () => {
    expect(contraste(token("foco"), token("preto"))).toBeLessThan(3)
    expect(contraste(token("foco-escuro"), token("fundo"))).toBeLessThan(3)
  })

  it("prova: a divisória decorativa não serve de limite de controle", () => {
    expect(css).toMatch(/--bv-linha:\s*rgba\(21, 32, 26, 0\.09\)/)
    expect(contraste(token("lona"), token("fundo"))).toBeLessThan(3)
  })

  it("prova: o cálculo bate com a referência (preto sobre branco = 21:1)", () => {
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21, 5)
  })
})
