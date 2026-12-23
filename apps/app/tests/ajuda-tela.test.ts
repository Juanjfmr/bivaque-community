import { Drawer } from "@base-ui/react/drawer"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement, type ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ChamadoDeAjuda } from "@/lib/dados/ajuda"
import { chaveDosChamados } from "@/src/ajuda/consulta"
import { PERGUNTAS_DE_AJUDA } from "@/src/ajuda/conteudo"
import { ProvedorDeAvisos } from "@/src/ds"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"
import { FormularioDeAjuda } from "@/src/telas/ajuda/FormularioDeAjuda"
import { SucessoDaAjuda } from "@/src/telas/ajuda/SucessoDaAjuda"
import { Ajuda } from "@/src/telas/voce/Ajuda"

const CONTA = "a".repeat(32)
const tela = vi.hoisted(() => ({ navegar: vi.fn() }))

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => tela.navegar,
}))

function responderChamado(partes: Partial<ChamadoDeAjuda> = {}): ChamadoDeAjuda {
  return {
    id: "a1000000-0000-4000-8000-000000000001",
    assunto: "defeito",
    texto: "O botão de enviar não abre.",
    situacao: "respondido",
    criadoEm: "2026-12-23T12:00:00.000Z",
    respondidoEm: "2026-12-23T13:00:00.000Z",
    resposta: "Corrigimos. Pode tentar de novo agora mesmo.",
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

function clienteComSessao(estado: "conta" | "visitante"): QueryClient {
  const cliente = novoCliente()
  cliente.setQueryData(
    CHAVE_DA_SESSAO,
    estado === "conta" ? { estado: "conta", escopo: CONTA, nivel: 2 } : { estado: "visitante" },
  )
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
  tela.navegar.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("tela da Ajuda", () => {
  it("lista as perguntas prontas e a seção de falar com a gente", () => {
    const html = renderizar(clienteComSessao("conta"), createElement(Ajuda))
    for (const item of PERGUNTAS_DE_AJUDA) expect(html).toContain(item.pergunta)
    expect(html).toContain("Toque na sua dúvida, ou fale com a gente.")
    expect(html).toContain("Falar com a gente")
    expect(html).toContain("Não achou sua resposta?")
  })

  it("com conta mostra Suas mensagens com situação, data e a resposta inteira", () => {
    const cliente = clienteComSessao("conta")
    cliente.setQueryData(chaveDosChamados(CONTA), {
      pages: [
        {
          chamados: [
            responderChamado(),
            responderChamado({
              id: "a1000000-0000-4000-8000-000000000002",
              assunto: "comunidade",
              situacao: "aberto",
              respondidoEm: null,
              resposta: null,
              texto: "Ainda esperando.",
            }),
          ],
          proximo: "2026-12-23T12:00:00.000Z|a1000000-0000-4000-8000-000000000002",
        },
      ],
      pageParams: [null],
    })
    const html = renderizar(cliente, createElement(Ajuda))
    expect(html).toContain("Suas mensagens")
    expect(html).toContain("Algo não funciona")
    expect(html).toContain("Respondido")
    expect(html).toContain("Em andamento")
    expect(html).toContain("Enviado em 23 de dezembro de 2026")
    expect(html).toContain("Corrigimos. Pode tentar de novo agora mesmo.")
    expect(html).toContain("Comunidade")
    expect(html).toContain("Ver mais")
  })

  it("sem nenhum chamado mostra o vazio com o próximo passo", () => {
    const cliente = clienteComSessao("conta")
    cliente.setQueryData(chaveDosChamados(CONTA), {
      pages: [{ chamados: [], proximo: null }],
      pageParams: [null],
    })
    const html = renderizar(cliente, createElement(Ajuda))
    expect(html).toContain("Você ainda não pediu ajuda pelo app.")
    expect(html).not.toContain("Ver mais")
  })

  it("erro ao carregar mostra o estado com Tentar de novo", () => {
    const cliente = clienteComSessao("conta")
    cliente
      .getQueryCache()
      .build(cliente, { queryKey: chaveDosChamados(CONTA) })
      .setState({
        status: "error",
        error: new Error("falhou"),
        fetchStatus: "idle",
        data: undefined,
        dataUpdatedAt: 0,
      })
    const html = renderizar(cliente, createElement(Ajuda))
    expect(html).toContain("Suas mensagens")
    expect(html).toContain("Tentar de novo")
  })

  it("visitante abre a Ajuda sem conta, sem Suas mensagens e com o botão Entrar", () => {
    const html = renderizar(clienteComSessao("visitante"), createElement(Ajuda))
    expect(html).toContain("Ajuda")
    expect(html).toContain("Falar com a gente")
    expect(html).not.toContain("Suas mensagens")
    expect(html).toContain("Entrar")
  })

  it("os títulos do acordeão ficam no nível do h2, sem pular do h1 para o h3", () => {
    const html = renderizar(clienteComSessao("visitante"), createElement(Ajuda))
    expect(html).toContain("<h1")
    expect(html).toMatch(/<h2[^>]*>.*?Quem pode publicar\?/s)
    expect(html).not.toContain("<h3")
  })
})

describe("sucesso da folha Falar com a gente", () => {
  it("anuncia Mensagem enviada e deixa o fechar no alvo do foco", () => {
    const html = renderToStaticMarkup(
      createElement(
        Drawer.Root,
        { open: true },
        createElement(SucessoDaAjuda, {
          descricao: "A resposta chega nos seus avisos, aqui no app.",
          onFechar: () => {},
        }),
      ),
    )
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain("Mensagem enviada")
    expect(html).toContain('id="ajuda-fechar"')
    expect(html).toContain("Fechar")
    expect(html).toContain("A resposta chega nos seus avisos, aqui no app.")
  })
})

describe("formulário Falar com a gente", () => {
  it("com conta não pede contato e mostra os assuntos na ordem do protótipo", () => {
    const html = renderToStaticMarkup(
      createElement(FormularioDeAjuda, {
        estado: "conta",
        escopo: CONTA,
        aoEnviado: () => {},
      }),
    )
    expect(html).not.toContain("Onde respondemos?")
    const posicoes = [
      "Não consigo entrar",
      "Algo não funciona",
      "Golpe ou abuso",
      "Minha conta e meus dados",
      "Dúvida ou sugestão",
    ].map((rotulo) => html.indexOf(rotulo))
    expect(posicoes.every((posicao) => posicao >= 0)).toBe(true)
    expect([...posicoes].sort((a, b) => a - b)).toEqual(posicoes)
  })

  it("sem conta pede o contato e explica que só serve para responder", () => {
    const html = renderToStaticMarkup(
      createElement(FormularioDeAjuda, {
        estado: "visitante",
        escopo: CONTA,
        aoEnviado: () => {},
      }),
    )
    expect(html).toContain("Onde respondemos?")
    expect(html).toContain("Usamos só para responder.")
    expect(html).toContain("E-mail ou telefone com DDD")
  })
})
