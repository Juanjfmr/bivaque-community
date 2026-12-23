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
    expect(html).toContain("Manaus ainda não tem publicações")
    expect(html).toContain("Onde procurar os desapegos")
    expect(html).toContain("Cidade")
    expect(html).toContain("Bairro")
  })

  it("sem bairro confirmado não inventa pílula de Bairro (negativo)", () => {
    const html = renderizarExplorar(cidadeVazia({ bairro: null }))
    expect(html).toContain("Manaus ainda não tem publicações")
    expect(html).not.toContain("Onde procurar os desapegos")
  })

  it("desapego do Início aparece em trilho com preço e bairro", () => {
    const html = renderizarExplorar(
      cidadeVazia({
        anuncios: [{ id: "a1", title: "Sofá", tipo: "item", precoCentavos: 0, bairro: "Centro" }],
      }),
    )
    expect(html).toContain("Desapegos da cidade")
    expect(html).toContain("Sofá")
    expect(html).toContain("Doação")
    expect(html).toContain("Centro")
  })
})
