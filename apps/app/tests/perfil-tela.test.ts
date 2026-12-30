import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement, type ReactElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { PerfilDeMembro } from "@/lib/dados/perfil"
import type { PerguntaDaConversa } from "@/lib/dados/perguntas"
import { CartaoResposta, MuralPergunta, ProvedorDeAvisos } from "@/src/ds"
import { perfilDoAutor } from "@/src/perguntas/acoes"
import type { Rotador } from "@/src/perguntas/navegacao"
import { abrirPerfil, chaveDoPerfilDeMembro, voltarDoPerfil } from "@/src/perguntas/perfil"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { Conversa } from "@/src/telas/comunidade/Conversa"
import { Perfil } from "@/src/telas/comunidade/Perfil"

const CONTA = "a".repeat(32)
const ID = "a0000000-0000-4000-8000-000000000001"
const nada = () => undefined

vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ id: ID }),
  useLocation: () => ({ pathname: `/perfil/${ID}`, search: {}, searchStr: "", state: {} }),
  useNavigate: () => vi.fn(),
  useRouter: () => ({ history: { back: vi.fn(), canGoBack: () => true }, navigate: vi.fn() }),
}))

const PERFIL: PerfilDeMembro = {
  id: ID,
  nome: "Marina Duarte",
  bio: "Gosto de trocar livros.",
  cidade: "Manaus",
  contaConfirmada: false,
  publicacoes: [{ id: "p1", texto: "Feira de livros no sábado", criadaEm: "2026-11-15T12:00:00Z" }],
  eventos: [{ id: "e1", titulo: "Café na praça", comecaEm: "2026-11-20T12:00:00Z" }],
  afiliacao: { armedForce: null, om: null },
}

function novoCliente(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
}

function renderizar(cliente: QueryClient, elemento: ReactElement): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(ProvedorDeAvisos, null as never, elemento as ReactNode),
    ),
  )
}

function comDados(dados: PerfilDeMembro): string {
  const cliente = novoCliente()
  cliente.setQueryData(chaveDoPerfilDeMembro(CONTA, ID), dados)
  return renderizar(cliente, createElement(Perfil))
}

function comFalha(erro: Error, data?: PerfilDeMembro): string {
  const cliente = novoCliente()
  cliente
    .getQueryCache()
    .build(cliente, { queryKey: chaveDoPerfilDeMembro(CONTA, ID) })
    .setState({ status: "error", error: erro, fetchStatus: "idle", data })
  return renderizar(cliente, createElement(Perfil))
}

beforeEach(() => {
  fixarEscopoDaConta(CONTA)
})

afterEach(() => {
  onlineManager.setOnline(true)
})

describe("tela do perfil de outra pessoa", () => {
  it("mostra nome, bio, encontros e publicações", () => {
    const html = comDados(PERFIL)
    for (const texto of [
      "Marina Duarte",
      "Gosto de trocar livros.",
      "Encontros que organiza",
      "Café na praça",
      "Feira de livros no sábado",
      "15 de novembro de 2026",
    ]) {
      expect(html, texto).toContain(texto)
    }
    expect(html).not.toContain("Nada para mostrar no perfil")
  })

  it("Força e OM aparecem uma a uma, só como o servidor liberou", () => {
    const soForca = comDados({ ...PERFIL, afiliacao: { armedForce: "aeronautica", om: null } })
    expect(soForca).toContain("Aeronáutica")
    expect(soForca).not.toContain(">Unidade (OM)<")
    const soOm = comDados({ ...PERFIL, afiliacao: { armedForce: null, om: "OM de teste" } })
    expect(soOm).toContain("OM de teste")
    expect(soOm).toContain(">Unidade (OM)<")
    expect(soOm).not.toContain(">Força<")
  })

  it("sem afiliação liberada não mostra rótulo nem explica a ausência (negativo)", () => {
    const html = comDados(PERFIL)
    expect(html).not.toContain(">Força<")
    expect(html).not.toContain(">Unidade (OM)<")
    const desconhecida = comDados({ ...PERFIL, afiliacao: { armedForce: "outra", om: " " } })
    expect(desconhecida).not.toContain("<dl")
  })

  it("mostra a cidade e a conta confirmada em uma linha, com o selo", () => {
    const html = comDados({ ...PERFIL, contaConfirmada: true })
    expect(html).toContain(">Manaus. Conta confirmada<")
    expect(html).toContain("bg-background text-primary")
  })

  it("conta não confirmada mostra só a cidade, sem selo nem explicação (negativo)", () => {
    const html = comDados(PERFIL)
    expect(html).toContain(">Manaus<")
    expect(html).not.toMatch(/confirmad/i)
    expect(html).not.toContain("bg-background text-primary")
    expect(comDados({ ...PERFIL, cidade: " " })).not.toContain("Manaus")
  })

  // Quem abre o perfil acabou de ler uma pergunta desta pessoa, e pergunta não
  // vem nesta leitura: dizer que ela não publicou nada seria falso.
  it("sem atividade diz onde ficam as perguntas, sem afirmar que a pessoa nada publicou", () => {
    const html = comDados({ ...PERFIL, bio: "", publicacoes: [], eventos: [] })
    expect(html).toContain("Marina Duarte")
    expect(html).toContain("Nada para mostrar no perfil")
    expect(html).toContain("Perguntas e respostas não ficam no perfil")
    expect(html).not.toMatch(/nenhuma publicação|ainda não publicou/i)
  })

  it("carregando, erro, sem conexão, 401, 403 e 404 têm estado próprio", () => {
    expect(renderizar(novoCliente(), createElement(Perfil))).toContain('aria-label="Carregando"')
    expect(comFalha(new FalhaDaApi("indisponivel", 503, null, null))).toContain("Não carregou")
    expect(comFalha(new FalhaDaApi("rede", 0, null, null))).toContain("Sem conexão")
    expect(comFalha(new FalhaDaApi("sem-sessao", 401, null, null))).toContain("Entrar")
    expect(comFalha(new FalhaDaApi("recusado", 403, null, null))).toContain(
      "Sua conta não pode ver este perfil agora.",
    )
    expect(comFalha(new FalhaDaApi("nao-encontrado", 404, null, null))).toContain(
      "Perfil indisponível",
    )
  })

  it("releitura com 404 tira da tela o que já tinha vindo (negativo)", () => {
    const antes = { ...PERFIL, afiliacao: { armedForce: "marinha", om: "OM de teste" } }
    const html = comFalha(new FalhaDaApi("nao-encontrado", 404, null, null), antes)
    expect(html).toContain("Perfil indisponível")
    expect(html).not.toContain("Marina Duarte")
    expect(html).not.toContain("OM de teste")
  })

  it("sem rede e sem dado diz que está sem conexão", () => {
    onlineManager.setOnline(false)
    const cliente = novoCliente()
    cliente
      .getQueryCache()
      .build(cliente, { queryKey: chaveDoPerfilDeMembro(CONTA, ID) })
      .setState({ status: "pending", fetchStatus: "paused" })
    expect(renderizar(cliente, createElement(Perfil))).toContain("Sem conexão")
  })
})

describe("o nome abre o perfil", () => {
  const autoria = { autor: "Marina", autorId: ID, propria: false }

  it("só quando há nome e id de outra pessoa", () => {
    expect(perfilDoAutor(autoria)).toBe(ID)
    expect(perfilDoAutor({ ...autoria, propria: true })).toBeNull()
    expect(perfilDoAutor({ ...autoria, autorId: "" })).toBeNull()
    expect(perfilDoAutor({ ...autoria, autor: " " })).toBeNull()
    expect(perfilDoAutor({ ...autoria, removida: true })).toBeNull()
  })

  const resposta = {
    corpo: "Atende no sábado.",
    criadaEm: "2026-12-01T12:00:00Z",
    removida: false,
    editada: false,
    verbete: null,
    negocio: null,
    util: { total: 0, minha: false, podeMarcar: false },
  }
  const DADOS: PerguntaDaConversa = {
    pergunta: {
      id: "p1",
      titulo: "Quem conserta geladeira?",
      corpo: "",
      assunto: "",
      criadaEm: "2026-12-01T12:00:00Z",
      editada: false,
      resolvida: false,
      resolvidaPorResposta: null,
      cidade: "Manaus",
      grupo: null,
      salva: false,
      seguem: 0,
      ...autoria,
    },
    respostas: [
      { ...resposta, id: "r1", autor: "Rafael", autorId: "u2", propria: false },
      { ...resposta, id: "r2", autor: "Eu Mesma", autorId: "u3", propria: true },
      { ...resposta, id: "r3", autor: "Família no Centro", autorId: "", propria: false },
    ],
  }

  it("na conversa, quem perguntou e quem respondeu; o próprio nome e autoria sem id não", () => {
    const html = renderizar(
      novoCliente(),
      createElement(Conversa, {
        dados: DADOS,
        origem: undefined,
        voltar: nada,
        emColuna: false,
      }),
    )
    expect(html).toContain('aria-label="Marina, ver perfil"')
    expect(html).toContain('aria-label="Rafael, ver perfil"')
    expect(html).toContain("Família no Centro")
    expect(html.match(/ver perfil/g)).toHaveLength(2)
  })

  it("o botão do nome tem 48 px e não fica dentro de outro botão", () => {
    const mural = renderToStaticMarkup(
      createElement(MuralPergunta, {
        titulo: "Quem conserta geladeira?",
        rotulo: "Ninguém respondeu ainda",
        detalhe: "há 3 h",
        autor: { nome: "Marina", onAbrir: nada },
        onConheco: nada,
        onVer: nada,
      }),
    )
    const cartao = renderToStaticMarkup(
      createElement(CartaoResposta, { quem: "Rafael", onQuem: nada, ha: "", txt: "", uteis: 0 }),
    )
    for (const html of [mural, cartao]) {
      expect(html).toMatch(/<button[^>]*ver perfil[^>]*min-h-12/)
      expect(html).not.toMatch(/<button(?:(?!<\/button>).)*<button/s)
    }
    expect(mural.indexOf("Quem conserta")).toBeLessThan(mural.indexOf("ver perfil"))
  })

  it("leva a origem no histórico, nunca na URL, e nada além do id", async () => {
    const navegar = vi.fn()
    await abrirPerfil({ navegar, id: ID, origem: "/pergunta/p1" })
    const opcoes = navegar.mock.calls[0]?.[0]
    expect(opcoes.href).toBe(`/perfil/${ID}`)
    expect(opcoes.state({ origemAtualizada: true })).toEqual({ origem: "/pergunta/p1" })
    navegar.mockClear()
    await abrirPerfil({ navegar, id: "", origem: "/pergunta/p1" })
    expect(navegar).not.toHaveBeenCalled()
  })

  function rotador(podeVoltar: boolean) {
    const back = vi.fn()
    const navigate = vi.fn()
    const router: Rotador = { navigate, history: { back, canGoBack: () => podeVoltar } }
    return { router, back, navigate }
  }

  it("Voltar retorna à pergunta e à lista pelo histórico", async () => {
    for (const origem of ["/pergunta/p1", "/comunidade?filtro=minhas"]) {
      const { router, back, navigate } = rotador(true)
      await voltarDoPerfil(router, origem)
      expect(back).toHaveBeenCalledOnce()
      expect(navigate).not.toHaveBeenCalled()
    }
  })

  it("sem histórico vai à origem; origem ausente ou de fora cai na Comunidade", async () => {
    const casos = [
      [false, "/pergunta/p1", "/pergunta/p1"],
      [true, undefined, "/comunidade"],
      [true, "//fora.invalid", "/comunidade"],
      [true, "/pergunta/p1/../../entrar", "/comunidade"],
    ] as const
    for (const [podeVoltar, origem, destino] of casos) {
      const { router, back, navigate } = rotador(podeVoltar)
      await voltarDoPerfil(router, origem)
      expect(back).not.toHaveBeenCalled()
      expect(navigate).toHaveBeenCalledWith({ href: destino, replace: true })
    }
  })
})
