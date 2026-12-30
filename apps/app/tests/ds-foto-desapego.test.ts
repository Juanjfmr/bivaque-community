import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { CartaoDesapego, FotoDesapego } from "@/src/ds/componentes/CartaoDesapego"

describe("foto do desapego", () => {
  it("sem foto mostra a ilustração de reserva", () => {
    const html = renderToStaticMarkup(createElement(FotoDesapego, {}))
    expect(html).toContain("<svg")
    expect(html).not.toContain("<img")
  })

  it("com foto mantém a reserva por baixo enquanto a imagem não carrega", () => {
    const html = renderToStaticMarkup(
      createElement(FotoDesapego, {
        fotos: ["https://exemplo.invalid/sofa.jpg"],
        titulo: "Sofá",
      }),
    )
    expect(html).toContain("<svg")
    expect(html.indexOf("<svg")).toBeLessThan(html.indexOf("<img"))
    expect(html).toContain('alt="Sofá"')
  })

  it("sem ilustração e sem foto não desenha nada (negativo)", () => {
    const html = renderToStaticMarkup(createElement(FotoDesapego, { ilustracao: false }))
    expect(html).not.toContain("<svg")
    expect(html).not.toContain("<img")
  })

  it("o cartão em destaque mostra o bairro, o título e o preço", () => {
    const html = renderToStaticMarkup(
      createElement(CartaoDesapego, {
        variante: "destaque",
        titulo: "Sofá",
        preco: 0,
        bairro: "Centro",
        ha: "há 2 h",
        onAbrir: () => {},
      }),
    )
    expect(html).toContain("Perto de você, em Centro")
    expect(html).toContain("Sofá")
    expect(html).toContain("Grátis, há 2 h")
  })
})
