import { describe, expect, it } from "vitest"
// @ts-expect-error — script .mjs sem tipos, testado pelo comportamento
import { avaliar, TETOS } from "../scripts/orcamento.mjs"

const dentro = {
  iniciais: 1,
  jsInicialGzip: 90 * 1024,
  maiorChunk: { nome: "index.js", bytes: 280 * 1024 },
  fontes: 53 * 1024,
  vazamentos: [] as string[],
}

describe("orçamento do app", () => {
  it("passa dentro dos tetos", () => {
    expect(avaliar(dentro, TETOS)).toEqual([])
  })

  it("reprova JS inicial, chunk, fontes e código de dev/demo acima do teto", () => {
    const erros = avaliar(
      {
        iniciais: 3,
        jsInicialGzip: TETOS.jsInicialGzip + 1,
        maiorChunk: { nome: "telas.js", bytes: TETOS.chunkCru + 1 },
        fontes: TETOS.fontes + 1,
        vazamentos: ["kit.js"],
      },
      TETOS,
    )
    expect(erros).toHaveLength(4)
    expect(erros.join("\n")).toMatch(/JS inicial/)
    expect(erros.join("\n")).toMatch(/kit\.js/)
  })
})
