import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement, type ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { AvisoRecebido, ListaDeAvisos } from "@/lib/dados/avisos"
import { chaveDosAvisos } from "@/src/avisos/consulta"
import { ProvedorDeAvisos } from "@/src/ds"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { Avisos } from "@/src/telas/avisos/Avisos"

const CONTA = "a".repeat(32)
const OUTRA_CONTA = "b".repeat(32)

const tela = vi.hoisted(() => ({
  localizacao: { pathname: "/avisos", search: {}, searchStr: "", state: {} as unknown },
  navegar: vi.fn(),
  rem: 90,
}))

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => tela.localizacao,
  useNavigate: () => tela.navegar,
  useRouter: () => ({}),
}))
/* a página do computador; no celular o conteúdo mora numa folha, que só existe com DOM */
vi.mock("@/src/ds/disposicao", async (original) => {
  const real = await original<typeof import("@/src/ds/disposicao")>()
  return { ...real, useDisposicao: () => real.disposicaoPara(tela.rem) }
})

function aviso(partes: Partial<AvisoRecebido> = {}): AvisoRecebido {
  return {
    id: "a1",
    texto: "enviou uma mensagem direta",
    destino: "/app/conversa/c1000000-0000-4000-8000-000000000001",
    assunto: null,
    lida: false,
    criadaEm: "2026-12-23T12:00:00.000Z",
    tipo: "direct_message",
    grupo: "direct_message|created|conversation|c1000000-0000-4000-8000-000000000001",
    total: 1,
    ...partes,
  }
}

function novoCliente(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryOnMount: false, refetchOnMount: false, staleTime: 30_000 },
    },
  })
}

function clienteComLista(lista: ListaDeAvisos): QueryClient {
  const cliente = novoCliente()
  cliente.setQueryData(chaveDosAvisos(CONTA), { pages: [lista], pageParams: [null] })
  return cliente
}

function clienteComErro(erro: unknown): QueryClient {
  const cliente = novoCliente()
  const consulta = cliente.getQueryCache().build(cliente, { queryKey: chaveDosAvisos(CONTA) })
  consulta.setState({
    status: "error",
    error: erro as Error,
    fetchStatus: "idle",
    data: undefined,
    dataUpdatedAt: 0,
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
  tela.localizacao = { pathname: "/avisos", search: {}, searchStr: "", state: {} }
  tela.navegar.mockClear()
  tela.rem = 90
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("avisos: tela", () => {
  it("aviso com destino que existe no app aparece ligado à sua rota", () => {
    const html = renderizar(
      clienteComLista({ avisos: [aviso()], proximo: null, naoLidos: 1 }),
      createElement(Avisos),
    )
    expect(html).toContain("enviou uma mensagem direta")
    expect(html).toContain('data-destino="conversa"')
    expect(html).toContain("Não lida")
    expect(html).toContain("Marcar todas como lidas")
    expect(html).toContain("Conversas")
  })

  it("a tela se chama Notificações e o aviso não repete data nem hora", () => {
    const html = renderizar(
      clienteComLista({
        avisos: [aviso({ criadaEm: "2026-12-23T12:00:00.000Z" })],
        proximo: null,
        naoLidos: 1,
      }),
      createElement(Avisos),
    )
    expect(html).toContain("Notificações</h1>")
    expect(html).toContain("Antes</h")
    expect(html).not.toMatch(/23 de dez|\d{2}:\d{2}/)
  })

  it("diz de qual pergunta o aviso fala; sem assunto, fica só a frase", () => {
    const comAssunto = (assunto: string | null) =>
      renderizar(
        clienteComLista({
          avisos: [aviso({ texto: "Ana respondeu à sua pergunta", assunto })],
          proximo: null,
          naoLidos: 1,
        }),
        createElement(Avisos),
      )
    expect(comAssunto("Quem faz frete?")).toContain(">Quem faz frete?</span>")
    expect(comAssunto("Quem faz frete?")).toContain(
      "Marcar como lida · Ana respondeu à sua pergunta · Quem faz frete?",
    )
    expect(comAssunto(null)).toContain('"Marcar como lida · Ana respondeu à sua pergunta"')
  })

  it("no celular fica por cima do Explorar, que não recebe toque", () => {
    tela.rem = 23
    const html = renderizar(
      clienteComLista({ avisos: [aviso()], proximo: null, naoLidos: 1 }),
      createElement(Avisos),
    )
    expect(html).toContain("<div inert")
    expect(html).not.toContain("O que aconteceu na cidade enquanto você estava fora.")
  })

  it("destino sem tela no app aparece sem link e com Marcar como lida", () => {
    const html = renderizar(
      clienteComLista({
        avisos: [
          aviso({
            id: "a2",
            tipo: "event_rsvp",
            texto: "confirmou presença no seu evento",
            destino: "/app/evento/e1000000-0000-4000-8000-000000000001",
            grupo: "event_rsvp|created|event|e1000000-0000-4000-8000-000000000001",
          }),
        ],
        proximo: null,
        naoLidos: 1,
      }),
      createElement(Avisos),
    )
    expect(html).toContain("confirmou presença no seu evento")
    expect(html).toContain('data-destino="sem-tela"')
    expect(html).not.toContain('data-destino="evento"')
    expect(html).toContain("Marcar como lida")
  })

  it("sem não lidos não mostra Marcar todas como lidas", () => {
    const html = renderizar(
      clienteComLista({ avisos: [aviso({ lida: true })], proximo: null, naoLidos: 0 }),
      createElement(Avisos),
    )
    expect(html).not.toContain("Marcar todas como lidas")
    expect(html).not.toContain("Não lida")
    expect(html).toContain("Tudo em dia")
    expect(html).toContain("Já lidas")
    expect(html).toContain("Preferências de aviso")
  })

  it("vazio diz o que vai aparecer aqui e não inventa aviso", () => {
    const html = renderizar(
      clienteComLista({ avisos: [], proximo: null, naoLidos: 0 }),
      createElement(Avisos),
    )
    expect(html).toContain("Nenhum aviso por enquanto")
    expect(html).toContain("As novidades da cidade e da família aparecem aqui.")
    expect(html).not.toContain("Explorar a cidade")
    expect(html).toContain("Conversas")
  })

  it("com próxima página mostra Ver mais avisos", () => {
    const html = renderizar(
      clienteComLista({ avisos: [aviso()], proximo: "20", naoLidos: 1 }),
      createElement(Avisos),
    )
    expect(html).toContain("Ver mais avisos")
  })

  it("troca de conta não lê os avisos da conta anterior", () => {
    const cliente = clienteComLista({
      avisos: [aviso({ texto: "Aviso da conta A" })],
      proximo: null,
      naoLidos: 1,
    })
    fixarEscopoDaConta(OUTRA_CONTA)
    const html = renderizar(cliente, createElement(Avisos))
    expect(html).not.toContain("Aviso da conta A")
    expect(html).toContain("Carregando avisos")
  })

  it.each([
    ["401", new FalhaDaApi("sem-sessao", 401), "Sua sessão expirou", "Entrar"],
    [
      "403",
      new FalhaDaApi("recusado", 403),
      "Sua conta não pode fazer isso agora.",
      "Ir para o início",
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
    const html = renderizar(clienteComErro(erro), createElement(Avisos))
    expect(html).toContain(texto)
    expect(html).toContain(acao)
    if (_nome === "403") expect(html).not.toContain(">Entrar<")
  })

  it("sem dados ainda mostra o esqueleto", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    )
    const html = renderizar(novoCliente(), createElement(Avisos))
    expect(html).toContain("Carregando avisos")
  })
})
