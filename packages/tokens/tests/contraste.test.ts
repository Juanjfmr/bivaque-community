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

// [frente, fundo, mínimo]: 4,5 para texto, 3 para limite de controle e foco.
const PARES: [string, string, number][] = [
  ["ink", "canvas", 4.5],
  ["ink", "paper", 4.5],
  ["ink", "subtle", 4.5],
  ["ink-muted", "canvas", 4.5],
  ["ink-muted", "paper", 4.5],
  ["ink-muted", "subtle", 4.5],
  ["ink-muted", "forest-tint", 4.5],
  ["on-solid", "forest", 4.5],
  ["on-solid", "forest-pressed", 4.5],
  ["on-solid", "danger", 4.5],
  ["on-solid", "terracotta", 4.5],
  ["on-solid", "ink", 4.5], // Toast
  ["forest-tint", "ink", 4.5], // ação Desfazer do Toast
  ["forest", "forest-tint", 4.5],
  ["forest", "canvas", 4.5],
  ["danger", "paper", 4.5],
  ["danger", "canvas", 4.5],
  ["danger", "danger-tint", 4.5],
  ["success", "success-tint", 4.5],
  ["warning", "warning-tint", 4.5],
  ["info", "info-tint", 4.5],
  ["terracotta", "canvas", 4.5],
  ["border", "paper", 3],
  ["border", "canvas", 3],
  ["border", "subtle", 3],
  ["focus", "canvas", 3],
  ["focus", "paper", 3],
]

describe("contraste dos tokens", () => {
  it.each(PARES)("%s sobre %s ≥ %s:1", (frente, fundo, minimo) => {
    expect(contraste(token(frente), token(fundo))).toBeGreaterThanOrEqual(minimo)
  })

  it("prova: a divisória decorativa não serve de limite de controle", () => {
    expect(contraste(token("hairline"), token("canvas"))).toBeLessThan(3)
  })

  it("prova: o cálculo bate com a referência (preto sobre branco = 21:1)", () => {
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21, 5)
  })
})
