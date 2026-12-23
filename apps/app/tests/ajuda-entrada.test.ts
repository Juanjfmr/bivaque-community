import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { FormularioDeAjuda } from "@/src/telas/ajuda/FormularioDeAjuda"
import { MolduraDaEntrada } from "@/src/telas/entrada/MolduraDaEntrada"

const CONTA = "a".repeat(32)

describe("caminho discreto de ajuda na entrada", () => {
  it("a moldura com ajuda mostra Preciso de ajuda e carrega a folha sob demanda", () => {
    const comAjuda = renderToStaticMarkup(
      createElement(MolduraDaEntrada, {
        titulo: "Qual é seu CPF?",
        passo: "cpf",
        ajuda: true,
      }),
    )
    expect(comAjuda).toContain("Preciso de ajuda")
    expect(comAjuda).not.toContain("Falar com a gente")

    const semAjuda = renderToStaticMarkup(
      createElement(MolduraDaEntrada, { titulo: "Qual é seu CPF?", passo: "cpf" }),
    )
    expect(semAjuda).not.toContain("Preciso de ajuda")
  })

  it("aberta da entrada já vem com o assunto Não consigo entrar marcado", () => {
    const html = renderToStaticMarkup(
      createElement(FormularioDeAjuda, {
        estado: "visitante",
        escopo: CONTA,
        assuntoInicial: "entrar",
        aoEnviado: () => {},
      }),
    )
    expect(html).toContain("Não consigo entrar")
    expect(html).toMatch(/checked="" value="entrar"/)
  })
})
