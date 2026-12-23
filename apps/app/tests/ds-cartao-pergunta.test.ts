import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { CartaoPergunta } from "@/src/ds/componentes/CartaoPergunta"

describe("CartaoPergunta sem dados que o servidor não manda", () => {
  it("não mostra tag nem horário vazios", () => {
    const saida = renderToStaticMarkup(
      createElement(CartaoPergunta, { titulo: "Qual escola?", respostas: 0, onClick: () => {} }),
    )
    expect(saida).toContain("Qual escola?")
    expect(saida).toContain("Sem resposta ainda")
    expect(saida).not.toContain("undefined")
  })

  it("mostra tag e horário quando existem", () => {
    const saida = renderToStaticMarkup(
      createElement(CartaoPergunta, {
        tag: "Escola",
        titulo: "Qual escola?",
        respostas: 2,
        ha: "há 2 h",
        onClick: () => {},
      }),
    )
    expect(saida).toContain("Escola")
    expect(saida).toContain("2 respostas")
    expect(saida).toContain("há 2 h")
  })
})
