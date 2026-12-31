import { describe, expect, it } from "vitest"
import { prepareQuestions } from "../../scripts/seed-perguntas.mjs"

const item = {
  titulo: "Quem indica um frete?",
  categoria: "transporte",
  resumo: "Há contatos de frete em Negócios.",
  negocios: { categoria: "mudanca_e_transporte", termo: "frete" },
}

describe("carga de perguntas", () => {
  it("monta pergunta e resumo", () => {
    const [row] = prepareQuestions([item])
    expect(row?.question).toEqual({ title: item.titulo, body: "", category: "transporte" })
    expect(row?.summary.source_url).toBeNull()
    expect(row?.summary.business_term).toBe("frete")
  })

  it.each([
    { ...item, categoria: "carro" },
    { ...item, titulo: "Qual o preço do frete?" },
    { ...item, fonte: { nome: "ANTT", url: "http://exemplo.invalid" } },
    { ...item, resumo: "curto" },
    { ...item, negocios: { categoria: "auto_mecanica_transporte" } },
  ])("recusa entrada inválida %#", (invalido) => {
    expect(() => prepareQuestions([invalido])).toThrow()
  })
})
