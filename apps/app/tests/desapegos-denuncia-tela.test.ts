import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { AnuncioDetalhado } from "@/lib/dados/mercado"
import { chaveDoAnuncio } from "@/src/desapegos/consulta"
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

function clienteComErro(erro: Error): QueryClient {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
  const chave = chaveDoAnuncio(CONTA, ID)
  cliente.setQueryData(chave, anuncio())
  const consulta = cliente.getQueryCache().find({ queryKey: chave })
  consulta?.setState({
    status: "error",
    error: erro,
    fetchStatus: "idle",
    data: undefined,
    dataUpdatedAt: 0,
  })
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
    pathname: `/anuncio/${ID}`,
    search: {},
    searchStr: "",
    state: {},
  }
  tela.navegar.mockClear()
})

describe("anúncio: denúncia só para quem não é o dono", () => {
  it("quem não é o dono vê o cuidado com golpe e a ação de avisar a moderação", () => {
    const html = renderizar(clienteCom(anuncio({ meu: false })))
    expect(html).toContain("Estante de madeira")
    expect(html).toContain("Veja antes de pagar")
    expect(html).toContain("Algo está estranho? Avise a gente")
  })

  it("o dono não vê a ação", () => {
    const html = renderizar(clienteCom(anuncio({ meu: true })))
    expect(html).toContain("Seu anúncio")
    expect(html).toContain("Entregue só com o dinheiro na conta")
    expect(html).toContain("Gerenciar")
    expect(html).not.toContain("Avise a gente")
  })

  it("anúncio encerrado para terceiro não oferece denúncia", () => {
    const html = renderizar(clienteCom(anuncio({ meu: false, status: "sold" })))
    expect(html).toContain("Este item já foi vendido")
    expect(html).not.toContain("Avise a gente")
  })

  it("anúncio ocultado (404) some para terceiro com saída para a lista", () => {
    const html = renderizar(
      clienteComErro(new FalhaDaApi("nao-encontrado", 404, "anuncio-nao-encontrado")),
    )
    expect(html).toContain("Anúncio não encontrado")
    expect(html).toContain("Ver desapegos")
    expect(html).not.toContain("Avise a gente")
  })
})
