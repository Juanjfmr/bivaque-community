import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AnuncioDetalhado } from "@/lib/dados/mercado"
import { chaveDoAnuncio } from "@/src/desapegos/consulta"
import { conversasDisponiveis, mostraInteresse } from "@/src/desapegos/conversa"
import { ProvedorDeAvisos } from "@/src/ds"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { Anuncio } from "@/src/telas/comunidade/Anuncio"

const ID = "a1000000-0000-4000-8000-000000000001"
const CONTA = "a".repeat(32)

const tela = vi.hoisted(() => ({
  localizacao: {
    pathname: "/anuncio/a1000000-0000-4000-8000-000000000001",
    search: {} as Readonly<Record<string, unknown>>,
    searchStr: "",
    state: {} as unknown,
  },
  navegar: vi.fn(),
  parametros: {} as { id?: string },
}))

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => tela.localizacao,
  useNavigate: () => tela.navegar,
  useRouter: () => ({ history: { back: vi.fn() } }),
  useParams: () => tela.parametros,
}))

function anuncio(partes: Partial<AnuncioDetalhado> = {}): AnuncioDetalhado {
  return {
    id: ID,
    tipo: "item",
    titulo: "Estante de madeira",
    descricao: "Em bom estado.",
    precoCents: 18000,
    deal: null,
    bairro: "Centro",
    cidade: "Manaus",
    status: "active",
    mesDaMudanca: null,
    condicao: "used",
    categoria: "casa_moveis",
    quartos: null,
    tipoImovel: null,
    areaM2: null,
    condoFeeCents: null,
    foto: null,
    salvo: false,
    criadoEm: "2026-12-20T12:00:00.000Z",
    localizacaoPublica: "aproximada",
    cep: null,
    retirada: "Na portaria",
    disponivelAte: "2030-01-15",
    doado: false,
    endereco: null,
    donoNome: "Ana",
    donoId: "u-ana",
    naListaAte: null,
    pagamento: null,
    mexidoEm: null,
    fotos: [],
    fotosDoDono: [],
    meu: false,
    ...partes,
  }
}

function clienteCom(dados: AnuncioDetalhado): QueryClient {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
  cliente.setQueryData(chaveDoAnuncio(CONTA, dados.id), dados)
  return cliente
}

function renderizar(cliente: QueryClient): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(ProvedorDeAvisos, null, createElement(Anuncio)),
    ),
  )
}

beforeEach(() => {
  fixarEscopoDaConta(CONTA)
  tela.parametros = { id: ID }
  tela.localizacao = {
    pathname: "/anuncio/a1000000-0000-4000-8000-000000000001",
    search: {},
    searchStr: "",
    state: {},
  }
  tela.navegar.mockClear()
})

describe("anúncio: Tenho interesse religado com as conversas", () => {
  it("conversasDisponiveis está ligado e mostraInteresse só esconde do dono", () => {
    expect(conversasDisponiveis).toBe(true)
    expect(mostraInteresse(false)).toBe(true)
    expect(mostraInteresse(true)).toBe(false)
  })

  it("quem não é o dono vê Tenho interesse e o texto não promete contato fora do app", () => {
    const html = renderizar(clienteCom(anuncio({ meu: false })))
    expect(html).toContain("Tenho interesse")
    expect(html).not.toMatch(/telefone|e-mail|whatsapp/i)
  })

  it("o dono não vê Tenho interesse", () => {
    const html = renderizar(clienteCom(anuncio({ meu: true })))
    expect(html).not.toContain("Tenho interesse")
  })
})
