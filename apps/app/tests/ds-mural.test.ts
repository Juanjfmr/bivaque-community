import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { ListaDePerguntas } from "@/lib/dados/perguntas"
import { ArteNome, iniciaisDoNegocio, MuralPergunta } from "@/src/ds"
import { formaDaCategoria } from "@/src/inicio/categorias"
import { semNenhumaPergunta } from "@/src/perguntas/consulta"

const nada = () => undefined

function pagina(partes: Partial<ListaDePerguntas> = {}): ListaDePerguntas {
  return { perguntas: [], proximo: null, cidade: "Manaus", resolvidas: 0, ...partes }
}

describe("MuralPergunta", () => {
  const base = { titulo: "Quem conserta geladeira?", rotulo: "Ninguém respondeu ainda" }

  it("com mais de uma esperando, conta e deixa passar", () => {
    const html = renderToStaticMarkup(
      createElement(MuralPergunta, {
        ...base,
        posicao: { atual: 1, total: 3 },
        onOutra: nada,
        onConheco: nada,
        onVer: nada,
      }),
    )
    expect(html).toContain("1 de 3")
    expect(html).toContain("Eu conheço alguém")
    expect(html).toContain("Não conheço")
  })

  it("com uma só, não inventa contagem nem próxima (negativo)", () => {
    const html = renderToStaticMarkup(
      createElement(MuralPergunta, { ...base, onOutra: nada, onConheco: nada, onVer: nada }),
    )
    expect(html).not.toContain("1 de")
    expect(html).not.toContain("Não conheço")
  })
})

describe("ArteNome", () => {
  it("usa as iniciais e a mesma cor para o mesmo negócio", () => {
    expect(iniciaisDoNegocio("Doce Aroma")).toBe("DA")
    const arte = () =>
      renderToStaticMarkup(createElement(ArteNome, { id: "n1", nome: "Doce Aroma" }))
    expect(arte()).toBe(arte())
    expect(arte()).toMatch(/--bv-nome-[1-8]/)
  })

  it("categoria desconhecida ganha a forma de reserva", () => {
    expect(formaDaCategoria("pets")).toBe("trevo8")
    expect(formaDaCategoria("nao-existe")).toBe("biscoito12")
  })
})

describe("cidade sem nenhuma pergunta", () => {
  it("só é vazia quando não há pergunta, resolvida nem página por vir", () => {
    expect(semNenhumaPergunta([pagina()])).toBe(true)
    expect(semNenhumaPergunta([pagina({ resolvidas: 2 })])).toBe(false)
    expect(semNenhumaPergunta([pagina({ proximo: "c" })])).toBe(false)
    expect(semNenhumaPergunta(undefined)).toBe(false)
    expect(semNenhumaPergunta([])).toBe(false)
  })
})
