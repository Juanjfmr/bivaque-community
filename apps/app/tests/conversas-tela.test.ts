import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement, type ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { Caixa, ConversaDaCaixa, DetalheDaConversa, Mensagem } from "@/lib/dados/conversas"
import { chaveDaCaixa, chaveDaConversa, chaveDosBloqueios } from "@/src/conversas/consulta"
import { guardarEstadoDoEnvio } from "@/src/conversas/envio"
import { guardarRascunhoDeMensagem, lerRascunhoDeMensagem } from "@/src/conversas/rascunho"
import { ProvedorDeAvisos } from "@/src/ds"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { Conversa } from "@/src/telas/conversas/Conversa"
import { Conversas } from "@/src/telas/conversas/Conversas"

const CONTA = "a".repeat(32)
const OUTRA_CONTA = "b".repeat(32)
const ID = "c1000000-0000-4000-8000-000000000001"
const OUTRO = "u-ana"

const tela = vi.hoisted(() => ({
  localizacao: {
    pathname: "/conversas",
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
  useRouter: () => ({
    history: { back: vi.fn(), canGoBack: () => true },
    navigate: tela.navegar,
  }),
  useParams: () => tela.parametros,
}))

function novoCliente(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryOnMount: false, refetchOnMount: false, staleTime: 30_000 },
    },
  })
}

function conversa(partes: Partial<ConversaDaCaixa> = {}): ConversaDaCaixa {
  return {
    id: ID,
    nome: "Ana Souza",
    outroId: OUTRO,
    tipo: "listing",
    contextoId: "a1000000-0000-4000-8000-000000000002",
    ultima: "Oi, ainda tem?",
    ultimaEm: new Date().toISOString(),
    porLer: false,
    ...partes,
  }
}

function mensagem(id: string, partes: Partial<Mensagem> = {}): Mensagem {
  return {
    id,
    conteudo: `Mensagem ${id}`,
    minha: false,
    criadaEm: "2026-12-23T12:00:00.000Z",
    ...partes,
  }
}

function detalhe(partes: Partial<DetalheDaConversa> = {}): DetalheDaConversa {
  return {
    conversa: conversa(),
    assunto: { titulo: "Estante de madeira", foto: null, precoCents: 18000 },
    mensagens: [
      mensagem("m1", { conteudo: "Ainda tenho sim.", minha: true }),
      mensagem("m2", { conteudo: "Combinamos a retirada?" }),
    ],
    anterior: null,
    ...partes,
  }
}

function clienteDaCaixa(caixa: Caixa): QueryClient {
  const cliente = novoCliente()
  cliente.setQueryData(chaveDaCaixa(CONTA), { pages: [caixa], pageParams: [null] })
  return cliente
}

function clienteComErroCaixa(erro: unknown): QueryClient {
  const cliente = novoCliente()
  const consulta = cliente.getQueryCache().build(cliente, { queryKey: chaveDaCaixa(CONTA) })
  consulta.setState({
    status: "error",
    error: erro as Error,
    fetchStatus: "idle",
    data: undefined,
    dataUpdatedAt: 0,
  })
  return cliente
}

function clienteDaConversa(dados: DetalheDaConversa): QueryClient {
  const cliente = novoCliente()
  cliente.setQueryData(chaveDaConversa(CONTA, dados.conversa.id), dados)
  cliente.setQueryData(chaveDaCaixa(CONTA), {
    pages: [{ conversas: [dados.conversa], proximo: null, porLer: 0 }],
    pageParams: [null],
  })
  cliente.setQueryData(chaveDosBloqueios(CONTA), [])
  return cliente
}

function clienteComErroConversa(erro: unknown): QueryClient {
  const cliente = novoCliente()
  const consulta = cliente.getQueryCache().build(cliente, {
    queryKey: chaveDaConversa(CONTA, ID),
  })
  consulta.setState({
    status: "error",
    error: erro as Error,
    fetchStatus: "idle",
    data: undefined,
    dataUpdatedAt: 0,
  })
  cliente.setQueryData(chaveDaCaixa(CONTA), {
    pages: [{ conversas: [], proximo: null, porLer: 0 }],
    pageParams: [null],
  })
  return cliente
}

function renderizar(cliente: QueryClient, elemento: ReactElement): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(ProvedorDeAvisos, null, elemento),
    ),
  )
}

beforeEach(() => {
  fixarEscopoDaConta(CONTA)
  tela.localizacao = { pathname: "/conversas", search: {}, searchStr: "", state: {} }
  tela.parametros = {}
  tela.navegar.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("conversas: caixa", () => {
  it("mostra nome público, última mensagem, hora e marcador de não lida", () => {
    const html = renderizar(
      clienteDaCaixa({ conversas: [conversa({ porLer: true })], proximo: null, porLer: 1 }),
      createElement(Conversas),
    )
    expect(html).toContain("Ana Souza")
    expect(html).toContain("Oi, ainda tem?")
    expect(html).toContain("agora")
    expect(html).toContain("Não lida")
    expect(html).toContain('data-lida="nao"')
    expect(html).not.toContain("Força")
  })

  it("conversa lida não ganha o marcador de não lida", () => {
    const html = renderizar(
      clienteDaCaixa({ conversas: [conversa({ porLer: false })], proximo: null, porLer: 0 }),
      createElement(Conversas),
    )
    expect(html).not.toContain("Não lida")
    expect(html).toContain('data-lida="sim"')
  })

  it("vazio leva aos Desapegos", () => {
    const html = renderizar(
      clienteDaCaixa({ conversas: [], proximo: null, porLer: 0 }),
      createElement(Conversas),
    )
    expect(html).toContain("Nenhuma conversa ainda")
    expect(html).toContain("Ver desapegos")
  })

  it("em uma coluna o cabeçalho da caixa tem Voltar", () => {
    const html = renderizar(
      clienteDaCaixa({ conversas: [], proximo: null, porLer: 0 }),
      createElement(Conversas),
    )
    expect(html).toContain('aria-label="Voltar"')
  })

  it("com próxima página mostra Ver mais conversas", () => {
    const html = renderizar(
      clienteDaCaixa({ conversas: [conversa()], proximo: "cursor", porLer: 0 }),
      createElement(Conversas),
    )
    expect(html).toContain("Ver mais conversas")
  })

  it("troca de conta não lê o cache da conta anterior", () => {
    const cliente = clienteDaCaixa({
      conversas: [conversa({ nome: "Nome da conta A" })],
      proximo: null,
      porLer: 0,
    })
    fixarEscopoDaConta(OUTRA_CONTA)
    const html = renderizar(cliente, createElement(Conversas))
    expect(html).not.toContain("Nome da conta A")
    expect(html).toContain("Carregando conversas")
  })

  it.each([
    ["401", new FalhaDaApi("sem-sessao", 401), "Sua sessão expirou", "Entrar"],
    [
      "403",
      new FalhaDaApi("recusado", 403),
      "Sua conta não pode fazer isso agora.",
      "Ver desapegos",
    ],
    [
      "404",
      new FalhaDaApi("nao-encontrado", 404),
      "Não encontramos o que você procurava.",
      "Tentar de novo",
    ],
    ["429", new FalhaDaApi("limite", 429), "Muitas tentativas seguidas", "Tentar de novo"],
    ["503", new FalhaDaApi("indisponivel", 503), "O serviço está indisponível", "Tentar de novo"],
    ["rede", new FalhaDaApi("rede", 0), "Sem conexão", "Tentar de novo"],
  ])("falha %s mostra o estado próprio", (_nome, erro, texto, acao) => {
    const html = renderizar(clienteComErroCaixa(erro), createElement(Conversas))
    expect(html).toContain(texto)
    expect(html).toContain(acao)
    if (_nome === "403") expect(html).not.toContain(">Entrar<")
  })

  it("sem dados ainda mostra o esqueleto", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    )
    const html = renderizar(novoCliente(), createElement(Conversas))
    expect(html).toContain("Carregando conversas")
  })
})

describe("conversas: conversa", () => {
  beforeEach(() => {
    fixarEscopoDaConta(CONTA)
    tela.localizacao = {
      pathname: `/conversa/${ID}`,
      search: {},
      searchStr: "",
      state: {},
    }
    tela.parametros = { id: ID }
  })

  it("mostra nome, mensagens, assunto e compositor, sem dados de outra pessoa", () => {
    const cliente = clienteDaConversa(detalhe())
    const html = renderizar(cliente, createElement(Conversa))
    expect(html).toContain("Ana Souza")
    expect(html).toContain("Ainda tenho sim.")
    expect(html).toContain("Combinamos a retirada?")
    expect(html).toContain("Estante de madeira")
    expect(html).toContain("Sua mensagem")
    expect(html).toContain("Enviar")
    expect(html).toContain('data-mensagem="m1"')
    expect(html).toContain('data-mensagem="m2"')
    expect(html).not.toMatch(/Força|OM de|telefone|e-mail de/i)
    // o assunto não estica para ocupar a conversa e mostra a reserva sem foto
    expect(html).toContain("content-start")
    expect(html).toContain("#il-casa")
    expect(html).not.toContain("<img")
  })

  it("o rascunho persistido no compositor não segura as setas nem o Esc", () => {
    const cliente = clienteDaConversa(detalhe())
    guardarRascunhoDeMensagem(cliente, CONTA, ID, "Oi, ainda tem?")
    const html = renderizar(cliente, createElement(Conversa))
    expect(html).toContain("Oi, ainda tem?")
    expect(html).toMatch(/<textarea[^>]*data-rascunho-persistido/)
  })

  it("o anúncio da conversa mostra a foto com a ilustração de reserva por baixo", () => {
    const cliente = clienteDaConversa(
      detalhe({
        assunto: {
          titulo: "Sofá de três lugares",
          foto: "https://exemplo.invalid/sofa.jpg",
          precoCents: 45000,
        },
      }),
    )
    const html = renderizar(cliente, createElement(Conversa))
    expect(html).toContain('alt="Sofá de três lugares"')
    expect(html).toContain("https://exemplo.invalid/sofa.jpg")
    expect(html.indexOf("#il-casa")).toBeGreaterThan(-1)
    expect(html.indexOf("#il-casa")).toBeLessThan(html.indexOf("sofa.jpg"))
  })

  it("assunto sem foto (pergunta da comunidade) não ganha miniatura", () => {
    const cliente = clienteDaConversa(
      detalhe({
        conversa: conversa({ tipo: "recommendation_thread" }),
        assunto: { titulo: "Aceita troca?", foto: null, precoCents: null },
      }),
    )
    const html = renderizar(cliente, createElement(Conversa))
    expect(html).toContain("Aceita troca?")
    expect(html).not.toContain("#il-casa")
  })

  it("assunto fora do alcance (null) cai no rótulo do tipo, sem link", () => {
    const cliente = clienteDaConversa(
      detalhe({
        conversa: conversa({ tipo: "listing" }),
        assunto: null,
      }),
    )
    const html = renderizar(cliente, createElement(Conversa))
    expect(html).toContain("Anúncio")
    expect(html).not.toContain("Estante de madeira")
  })

  it("conversa bloqueada mostra o estado próprio com saída e sem compositor", () => {
    const cliente = clienteDaConversa(detalhe())
    cliente.setQueryData(chaveDosBloqueios(CONTA), [
      { id: OUTRO, nome: "Ana Souza", bloqueadoEm: "2026-12-23T12:00:00.000Z" },
    ])
    const html = renderizar(cliente, createElement(Conversa))
    expect(html).toContain("Você bloqueou Ana Souza")
    expect(html).toContain("Desbloquear")
    expect(html).toContain("Ver conversas")
    expect(html).not.toContain("Sua mensagem")
    // O histórico continua legível mesmo bloqueada.
    expect(html).toContain("Combinamos a retirada?")
  })

  it("conversa inexistente (404) mostra estado próprio com Ver conversas", () => {
    const html = renderizar(
      clienteComErroConversa(new FalhaDaApi("nao-encontrado", 404)),
      createElement(Conversa),
    )
    expect(html).toContain("Conversa não encontrada")
    expect(html).toContain("Ver conversas")
  })

  it("401 oferece Entrar e 403 oferece Ver conversas, nunca a mesma tela", () => {
    const semSessao = renderizar(
      clienteComErroConversa(new FalhaDaApi("sem-sessao", 401)),
      createElement(Conversa),
    )
    expect(semSessao).toContain("Sua sessão expirou")
    expect(semSessao).toContain("Entrar")

    const recusado = renderizar(
      clienteComErroConversa(new FalhaDaApi("recusado", 403)),
      createElement(Conversa),
    )
    expect(recusado).toContain("Não foi possível abrir esta conversa")
    expect(recusado).toContain("Sua conta não pode fazer isso agora.")
    expect(recusado).toContain("Ver conversas")
    expect(recusado).not.toContain(">Entrar<")
  })

  it.each([
    ["429", new FalhaDaApi("limite", 429), "Muitas tentativas seguidas"],
    ["503", new FalhaDaApi("indisponivel", 503), "O serviço está indisponível"],
    ["rede", new FalhaDaApi("rede", 0), "Sem conexão"],
  ])("falha %s na conversa mostra estado próprio com tentar de novo", (_nome, erro, texto) => {
    const html = renderizar(clienteComErroConversa(erro), createElement(Conversa))
    expect(html).toContain(texto)
    expect(html).toContain("Tentar de novo")
    expect(html).toContain("Voltar para as conversas")
  })

  it("sem id na URL não consulta nem inventa conversa", () => {
    tela.parametros = {}
    const html = renderizar(novoCliente(), createElement(Conversa))
    expect(html).toContain("Conversa não encontrada")
    expect(html).toContain("Ver conversas")
  })

  it("nivel dois necessário mantém o compositor e o texto com a saída para confirmar a conta", () => {
    const cliente = clienteDaConversa(detalhe())
    guardarRascunhoDeMensagem(cliente, CONTA, ID, "Oi, tudo bem?")
    guardarEstadoDoEnvio(cliente, CONTA, ID, {
      enviando: false,
      erro: "Enviar mensagens pede a verificação de documento. Confirme seu e-mail funcional ou envie um documento.",
      recusada: false,
      verificacao: true,
    })
    const html = renderizar(cliente, createElement(Conversa))
    expect(html).toContain("Sua mensagem")
    expect(html).toContain("Oi, tudo bem?")
    expect(html).toContain("verificação de documento")
    expect(html).toContain("Confirmar minha conta")
    expect(html).not.toContain("Não é possível enviar nesta conversa")
  })

  it("ao voltar depois de um envio recusado o compositor mantém o texto e o erro", () => {
    const cliente = clienteDaConversa(detalhe())
    guardarRascunhoDeMensagem(cliente, CONTA, ID, "Texto guardado")
    guardarEstadoDoEnvio(cliente, CONTA, ID, {
      enviando: false,
      erro: "Não é possível enviar a esta pessoa.",
      recusada: true,
      verificacao: false,
    })
    const html = renderizar(cliente, createElement(Conversa))
    expect(html).toContain("Sua mensagem")
    expect(html).toContain("Texto guardado")
    expect(html).toContain("Não é possível enviar a esta pessoa.")
    expect(html).not.toContain("Não é possível enviar nesta conversa")
    expect(lerRascunhoDeMensagem(cliente, CONTA, ID)).toBe("Texto guardado")
  })

  it("sair e voltar durante o envio mostra o envio em curso", () => {
    const cliente = clienteDaConversa(detalhe())
    guardarEstadoDoEnvio(cliente, CONTA, ID, {
      enviando: true,
      erro: "",
      recusada: false,
      verificacao: false,
    })
    const html = renderizar(cliente, createElement(Conversa))
    expect(html).toContain("Sua mensagem")
    expect(html).toContain('aria-busy="true"')
  })
})
