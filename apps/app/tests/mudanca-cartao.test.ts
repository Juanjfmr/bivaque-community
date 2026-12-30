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

function pagina(partes: Partial<InicioDaCidade> = {}): InicioDaCidade {
  return {
    cidade: "Belém",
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

function renderizar(conteudo: InicioDaCidade): string {
  fixarEscopoDaConta(CONTA)
  const cliente = new QueryClient()
  cliente.setQueryData(chaveDoInicio(CONTA, "cidade"), { pages: [conteudo], pageParams: [1] })
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client: cliente }, createElement(Explorar)),
  )
}

describe("cartão Minha Mudança do Explorar", () => {
  it("não cita data nem contagem; chama para a lista", () => {
    const html = renderizar(pagina({ chegada: { data: "2026-12-30" } }))
    expect(html).toContain("Minha Mudança")
    expect(html).toContain("Veja a sua lista")
    expect(html).toContain("O que fazer antes e depois de chegar.")
    expect(html).not.toContain("Chegada em")
    expect(html).not.toContain("Faltam")
    expect(html).not.toContain("Você já chegou")
  })
})
