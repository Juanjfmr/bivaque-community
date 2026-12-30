import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { ConsultaDeCidade } from "@/lib/dados/cidade"
import type { SugestaoDeNegocio } from "@/lib/dados/sugestoes-negocio"
import {
  AVISO_DO_TELEFONE,
  guardarRascunhoDaSugestao,
  limparRascunhosDaSugestao,
} from "@/src/negocios/sugestao"
import { chaveDasSugestoes } from "@/src/negocios/sugestoes"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"
import { MinhasSugestoes } from "@/src/telas/negocios/MinhasSugestoes"
import { Sugerir } from "@/src/telas/negocios/Sugerir"

const CONTA = "a".repeat(32)
const CIDADE_ID = "10000000-0000-4000-8000-000000000001"

const tela = vi.hoisted(() => ({
  localizacao: {
    pathname: "/negocios/sugerir",
    search: {} as Readonly<Record<string, unknown>>,
    searchStr: "",
    state: {} as unknown,
  },
  navegar: vi.fn(),
  voltar: vi.fn(),
}))

const disposicao = vi.hoisted(() => ({ umaColuna: false }))

vi.mock("@/src/ds", async (importar) => ({
  ...(await importar<typeof import("@/src/ds")>()),
  useDisposicao: () => disposicao,
}))
vi.mock("@/src/telas/Negocios", () => ({ Negocios: () => "negócios atrás" }))

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => tela.localizacao,
  useNavigate: () => tela.navegar,
  useRouter: () => ({ history: { back: tela.voltar } }),
}))

const CIDADE: ConsultaDeCidade = {
  cidade: { id: CIDADE_ID, nome: "Cidade Nova", uf: "AM" },
  atual: { id: CIDADE_ID, nome: "Cidade Nova" },
  minha: true,
  guia: [],
  encontros: [],
  desapegos: [],
  imoveis: [],
}

function clienteDeTela(nivel: 0 | 1 | 2 = 1): QueryClient {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
  cliente.setQueryData(CHAVE_DA_SESSAO, { estado: "conta", escopo: CONTA, nivel })
  cliente.setQueryData(["cidade", CONTA, "atual"], CIDADE)
  return cliente
}

function renderizar(cliente: QueryClient, elemento: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(createElement(QueryClientProvider, { client: cliente }, elemento))
}

function sugestao(partes: Partial<SugestaoDeNegocio> = {}): SugestaoDeNegocio {
  return {
    id: "10000000-0000-4000-8000-000000000010",
    nome: "Padaria Central",
    categoria: "alimentacao",
    bairro: "Centro",
    criadaEm: "2026-12-23T00:00:00Z",
    situacao: "recebida",
    ...partes,
  }
}

beforeEach(() => {
  fixarEscopoDaConta(CONTA)
  tela.localizacao = {
    pathname: "/negocios/sugerir",
    search: {},
    searchStr: "",
    state: {},
  }
  disposicao.umaColuna = false
  limparRascunhosDaSugestao()
  tela.navegar.mockClear()
  tela.voltar.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("tela de sugerir um negócio", () => {
  it("oferece achar o bairro pelo CEP", () => {
    expect(renderizar(clienteDeTela(), createElement(Sugerir))).toContain("Preencher pelo CEP")
  })

  it("mostra cidade atual, aviso antes do envio e campos; sem foto no nível 1", () => {
    const html = renderizar(clienteDeTela(1), createElement(Sugerir))
    expect(html).toContain("Sugerir novo negócio")
    expect(html).toContain("Onde o negócio atende em Cidade Nova.")
    expect(html).toContain("Nome do negócio")
    expect(html).toContain("Categoria")
    expect(html).toContain("Bairro")
    expect(html).toContain("Contato do negócio")
    expect(html).toContain("nunca a agenda toda")
    expect(html).toContain("Enviar sugestão")
    // O texto avisa antes: revisão e telefone do negócio, não pessoal de terceiro.
    expect(html).toContain("confere antes de publicar")
    expect(html).toContain("não o pessoal de alguém sem autorização")
    expect(html).not.toContain("Foto do negócio")
    expect(html).not.toContain("Adicionar foto")
    expect(html).not.toContain("Recebemos sua sugestão")
    expect(html).toContain("Suas sugestões")
    expect(html).not.toContain("Rascunho salvo")
  })

  it("no celular vira folha por cima de Negócios; no computador segue página", () => {
    const pagina = renderizar(clienteDeTela(), createElement(Sugerir))
    expect(pagina).toContain("<h1")
    expect(pagina).toContain('aria-label="Voltar"')
    expect(pagina).not.toContain("inert")

    disposicao.umaColuna = true
    const celular = renderizar(clienteDeTela(), createElement(Sugerir))
    expect(celular).toContain('<div inert="">negócios atrás</div>')
    expect(celular).not.toContain('aria-label="Voltar"')
  })

  it("mostra que o rascunho ficou, sem o número", () => {
    guardarRascunhoDaSugestao(CONTA, {
      nome: "Padaria Exemplo",
      categoria: "",
      bairro: "Centro",
      foto: null,
    })
    const html = renderizar(clienteDeTela(), createElement(Sugerir))
    expect(html).toContain("Padaria Exemplo")
    expect(html).toContain("Rascunho salvo, sem o número")
    expect(html).toContain("o número não fica guardado no rascunho")
  })

  it("não deixa enviar antes de a cidade chegar", () => {
    const cliente = clienteDeTela(1)
    cliente.removeQueries({ queryKey: ["cidade", CONTA, "atual"] })
    vi.stubGlobal("fetch", () => new Promise(() => {}))
    const botaoDeEnvio = (html: string) => html.match(/<button[^>]*type="submit"[^>]*>/)?.[0]
    expect(botaoDeEnvio(renderizar(cliente, createElement(Sugerir)))).toContain('disabled=""')
    expect(botaoDeEnvio(renderizar(clienteDeTela(1), createElement(Sugerir)))).not.toContain(
      'disabled=""',
    )
  })

  it("nível 2 oferece a foto opcional", () => {
    const html = renderizar(clienteDeTela(2), createElement(Sugerir))
    expect(html).toContain("Foto do negócio")
    expect(html).toContain("(opcional)")
    expect(html).toContain("Adicionar foto do negócio")
    expect(html).toContain(AVISO_DO_TELEFONE)
  })

  it("cidade que falhou não vira campo editável: explica e oferece tentar de novo", () => {
    const cliente = clienteDeTela(1)
    cliente.removeQueries({ queryKey: ["cidade", CONTA, "atual"] })
    const query = cliente.getQueryCache().build(cliente, { queryKey: ["cidade", CONTA, "atual"] })
    query.setState({
      status: "error",
      error: new FalhaDaApi("nao-encontrado", 404),
      fetchStatus: "idle",
    })
    const html = renderizar(cliente, createElement(Sugerir))
    expect(html).toContain("Não foi possível confirmar sua cidade atual.")
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("Cidade Nova")
  })
})

describe("lista das próprias sugestões", () => {
  function clienteComSugestoes(sugestoes: readonly SugestaoDeNegocio[]): QueryClient {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDasSugestoes(CONTA), {
      pages: [{ sugestoes: [...sugestoes], proximo: null }],
      pageParams: [null],
    })
    return cliente
  }

  it("mostra só Recebida ou Analisada, com nome, categoria e bairro", () => {
    const html = renderizar(
      clienteComSugestoes([
        sugestao({ id: "s1", nome: "Padaria Central", situacao: "recebida" }),
        sugestao({
          id: "s2",
          nome: "Chaveiro Bom",
          categoria: "assistencia_tecnica",
          bairro: "Flores",
          situacao: "analisada",
        }),
      ]),
      createElement(MinhasSugestoes),
    )
    expect(html).toContain("Padaria Central")
    expect(html).toContain("Recebida")
    expect(html).toContain("Chaveiro Bom")
    expect(html).toContain("Assistência técnica")
    expect(html).toContain("Flores")
    expect(html).toContain("Analisada")
    expect(html).not.toContain("telefone")
    expect(html).not.toContain("99999")
    expect(html).not.toContain("motivo")
    expect(html).not.toContain("operador")
  })

  it("sem sugestões a parte não aparece", () => {
    const html = renderizar(clienteComSugestoes([]), createElement(MinhasSugestoes))
    expect(html).toBe("")
  })

  it("503 pede nova tentativa sem prometer envio automático", () => {
    const cliente = clienteDeTela(1)
    const query = cliente.getQueryCache().build(cliente, {
      queryKey: chaveDasSugestoes(CONTA),
    })
    query.setState({
      status: "error",
      error: new FalhaDaApi("indisponivel", 503),
      fetchStatus: "idle",
    })
    const html = renderizar(cliente, createElement(MinhasSugestoes))
    expect(html).toContain("Serviço indisponível")
    expect(html).toContain("O serviço está indisponível agora. Tente de novo em instantes.")
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("sai sozinho quando a internet voltar")
  })

  it("403 vira sem permissão com o motivo", () => {
    const cliente = clienteDeTela(1)
    const query = cliente.getQueryCache().build(cliente, {
      queryKey: chaveDasSugestoes(CONTA),
    })
    query.setState({
      status: "error",
      error: new FalhaDaApi("recusado", 403, "sem-cidade"),
      fetchStatus: "idle",
    })
    const html = renderizar(cliente, createElement(MinhasSugestoes))
    expect(html).toContain("Não foi possível ver suas sugestões")
    expect(html).toContain("Escolha a sua cidade para ver os negócios de lá.")
  })

  it("sem conexão pede tentativa manual", () => {
    const cliente = clienteDeTela(1)
    const query = cliente.getQueryCache().build(cliente, {
      queryKey: chaveDasSugestoes(CONTA),
    })
    query.setState({
      status: "error",
      error: new FalhaDaApi("rede", 0),
      fetchStatus: "idle",
    })
    const html = renderizar(cliente, createElement(MinhasSugestoes))
    expect(html).toContain("Sem conexão")
    expect(html).toContain("Confira a internet e tente de novo.")
    expect(html).toContain("Tentar de novo")
  })
})
