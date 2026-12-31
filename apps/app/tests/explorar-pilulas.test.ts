import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import type { InicioDaCidade } from "@/lib/dados/inicio"
import { chaveDoInicio } from "@/src/inicio/consulta"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { Explorar } from "@/src/telas/explorar/Explorar"

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/", searchStr: "", state: {} }),
}))

const CONTA = "c".repeat(32)

function cidadeVazia(partes: Partial<InicioDaCidade> = {}): InicioDaCidade {
  return {
    cidade: "Manaus",
    perguntas: [],
    eventos: [],
    anuncios: [],
    negocios: [],
    totalDeNegocios: null,
    negociosDoBairro: null,
    grupos: [],
    proximo: null,
    lente: "cidade",
    bairro: null,
    chegada: null,
    ...partes,
  }
}

function renderizarExplorar(pagina: InicioDaCidade, lente: "cidade" | "bairro" = "cidade"): string {
  fixarEscopoDaConta(CONTA)
  const cliente = new QueryClient()
  cliente.setQueryData(chaveDoInicio(CONTA, lente), { pages: [pagina], pageParams: [1] })
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client: cliente }, createElement(Explorar)),
  )
}

describe("pílulas de lente no Explorar", () => {
  it("continuam visíveis no vazio geral quando a conta tem bairro", () => {
    const html = renderizarExplorar(cidadeVazia({ bairro: "Centro" }))
    expect(html).toContain("Manaus está começando")
    expect(html).toContain("Onde procurar os desapegos")
    expect(html).toContain("Cidade")
    expect(html).toContain("Bairro")
  })

  it("sem bairro confirmado não inventa pílula de Bairro (negativo)", () => {
    const html = renderizarExplorar(cidadeVazia({ bairro: null }))
    expect(html).toContain("Manaus está começando")
    expect(html).not.toContain("Onde procurar os desapegos")
  })

  it("Negócios da cidade diz o total e oferece a cidade e o bairro", () => {
    const loja = { id: "n1", nome: "Clima Frio", categoria: "assistencia_tecnica" }
    const html = renderizarExplorar(
      cidadeVazia({
        bairro: "Centro",
        negocios: [loja],
        totalDeNegocios: 7,
        negociosDoBairro: { total: 0, itens: [] },
      }),
    )
    expect(html).toContain("Negócios da cidade")
    expect(html).toContain("7 negócios")
    expect(html).toContain("Onde procurar os negócios")
    expect(html).toContain("Toda Manaus")
    expect(html).not.toContain("Vila")
  })

  it("quem mora na vila vê o selo no cartão da cidade; os outros não", () => {
    const loja = { id: "n1", nome: "Clima Frio", categoria: "assistencia_tecnica" }
    const html = renderizarExplorar(cidadeVazia({ negocios: [{ ...loja, vila: "entrega" }] }))
    expect(html).toContain("Entrega na vila")
    expect(renderizarExplorar(cidadeVazia({ negocios: [loja] }))).not.toContain("na vila")
  })

  it("sem bairro ou sem a contagem do servidor, não inventa total nem botões (negativo)", () => {
    const html = renderizarExplorar(
      cidadeVazia({ negocios: [{ id: "n1", nome: "Clima Frio", categoria: "pets" }] }),
    )
    expect(html).toContain("Clima Frio")
    expect(html).not.toContain("Onde procurar os negócios")
    expect(html).not.toMatch(/\d negócios?</)
  })

  it("diz há quanto tempo a pergunta espera, com a contagem fechada", () => {
    const espera = (id: string, horas: number) => ({
      id,
      title: `Pergunta ${id}`,
      respostas: 0,
      resolvida: false,
      criadaEm: new Date(Date.now() - horas * 3_600_000).toISOString(),
      grupo: null,
    })
    const respondida = { ...espera("p3", 5), respostas: 2 }
    const html = renderizarExplorar(
      cidadeVazia({ perguntas: [espera("p1", 3), espera("p2", 4), respondida], proximo: 2 }),
    )
    expect(html).toContain("há 3 h")
    expect(html).toContain("1 de 2")
    expect(html).not.toContain("ou mais")
    expect(html).toContain("2 respostas, há 5 h")
  })

  it("sem a data do servidor, o mural não inventa tempo (negativo)", () => {
    const html = renderizarExplorar(
      cidadeVazia({
        perguntas: [
          {
            id: "p1",
            title: "Frete?",
            respostas: 0,
            resolvida: false,
            criadaEm: null,
            grupo: null,
          },
        ],
      }),
    )
    expect(html).toContain("Frete?")
    expect(html).not.toMatch(/há \d/)
  })

  it("desapego do Início aparece em trilho com preço e bairro", () => {
    const html = renderizarExplorar(
      cidadeVazia({
        anuncios: [
          { id: "a1", title: "Sofá", tipo: "item", precoCentavos: 0, bairro: "Centro", foto: null },
        ],
      }),
    )
    expect(html).toContain("Desapegos da cidade")
    expect(html).toContain("Sofá")
    expect(html).toContain("Doação")
    expect(html).toContain("Centro")
    // Sem foto, o cartão não recebe imagem de anúncio (só a cena carrega imagem).
    expect(html).not.toContain('loading="lazy"')
  })

  it("cartão de desapego recebe a foto que o servidor manda", () => {
    const html = renderizarExplorar(
      cidadeVazia({
        anuncios: [
          {
            id: "a1",
            title: "Sofá",
            tipo: "item",
            precoCentavos: 100,
            bairro: "Centro",
            foto: "https://midia.example.invalid/f.jpg",
          },
        ],
      }),
    )
    expect(html).toContain('<img src="https://midia.example.invalid/f.jpg"')
  })
})
