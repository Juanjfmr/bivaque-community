import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { ListaDePerguntas } from "@/lib/dados/perguntas"
import { ArteNome, iniciaisDoNegocio, LinhaPergunta, MuralPergunta } from "@/src/ds"
import { formaDaCategoria } from "@/src/inicio/categorias"
import { semNenhumaPergunta } from "@/src/perguntas/consulta"
import { RostoDoNegocio } from "@/src/telas/comunidade/RostoDoNegocio"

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
    expect(html.match(/size-1\.5/g)).toHaveLength(3)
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

describe("LinhaPergunta", () => {
  const base = { titulo: "Pediatra?", detalhe: "2 respostas, há 3 h", onClick: nada }

  it("mostra o trecho da resposta e o rosto do negócio", () => {
    const negocio = { id: "n1", nome: "Clínica Sol", categoria: "saude_e_bem_estar" }
    const comRosto = (foto: string | null) =>
      renderToStaticMarkup(
        createElement(LinhaPergunta, {
          ...base,
          trecho: "Vá na Sol.",
          miniatura: createElement(RostoDoNegocio, { negocio: { ...negocio, foto } }),
        }),
      )
    expect(comRosto(null)).toContain("Vá na Sol.")
    expect(comRosto(null)).toContain("CS")
    expect(comRosto("https://exemplo.test/f.jpg")).toContain("https://exemplo.test/f.jpg")
  })

  it("sem resposta fica só a pergunta e a situação (negativo)", () => {
    expect(renderToStaticMarkup(createElement(LinhaPergunta, base))).not.toContain("line-clamp-2")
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
