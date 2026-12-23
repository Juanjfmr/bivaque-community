import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { Negocio } from "@/lib/dados/negocios"
import { ProvedorDeAvisos } from "@/src/ds"
import { chaveDaFicha } from "@/src/negocios/consulta"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"
import { Ficha } from "@/src/telas/negocios/Ficha"

const ID = "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60"
const CONTA = "a".repeat(32)

const tela = vi.hoisted(() => ({
  localizacao: {
    pathname: "/negocio/7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60",
    search: {} as Readonly<Record<string, unknown>>,
    searchStr: "",
    state: {} as unknown,
  },
  navegar: vi.fn(),
  voltar: vi.fn(),
  parametros: {} as { id?: string },
}))

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => tela.localizacao,
  useNavigate: () => tela.navegar,
  useRouter: () => ({ history: { back: tela.voltar } }),
  useParams: () => tela.parametros,
}))

function negocio(partes: Partial<Negocio> = {}): Negocio {
  return {
    id: ID,
    nome: "Climatiza",
    categoria: "assistencia_tecnica",
    categoriaNome: "Assistência técnica",
    descricao: "Limpeza e instalação de ar.",
    reivindicado: true,
    indicacoes: 0,
    salvo: false,
    cidade: "Cidade Nova",
    instagram: null,
    linkExterno: null,
    telefone: null,
    telefoneSecundario: null,
    podePedir: true,
    servicos: [],
    horario: null,
    bairros: [],
    foto: null,
    fotoDescricao: null,
    ...partes,
  }
}

function clienteDeTela(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
}

function clienteComFicha(dados: Negocio): QueryClient {
  const cliente = clienteDeTela()
  cliente.setQueryData(chaveDaFicha(CONTA, dados.id), dados, { updatedAt: Date.now() })
  return cliente
}

function renderizar(cliente: QueryClient): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(ProvedorDeAvisos, null, createElement(Ficha)),
    ),
  )
}

function comErro(erro: Error): QueryClient {
  const cliente = clienteDeTela()
  const chave = chaveDaFicha(CONTA, ID)
  const query = cliente.getQueryCache().build(cliente, { queryKey: chave })
  query.setState({ status: "error", error: erro, fetchStatus: "idle" })
  return cliente
}

beforeEach(() => {
  fixarEscopoDaConta(CONTA)
  tela.parametros = { id: ID }
  tela.localizacao = {
    pathname: `/negocio/${ID}`,
    search: {},
    searchStr: "",
    state: {},
  }
  tela.navegar.mockClear()
  tela.voltar.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  onlineManager.setOnline(true)
})

describe("ficha: id malformado não chama o servidor", () => {
  it("mostra negócio indisponível sem disparar requisição (negativo)", () => {
    tela.parametros = { id: "chaveiro" }
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    const html = renderizar(clienteDeTela())
    expect(html).toContain("Negócio indisponível")
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe("ficha: corrigir informação só para quem pode relatar", () => {
  it("esconde Corrigir informação quando é a ficha do próprio dono", () => {
    const html = renderizar(clienteComFicha(negocio({ reivindicado: true, podePedir: false })))
    expect(html).not.toContain("Corrigir informação")
    expect(html).toContain("É meu negócio")
  })

  it("mantém Corrigir informação para ficha reivindicada de outra pessoa", () => {
    const html = renderizar(clienteComFicha(negocio({ reivindicado: true, podePedir: true })))
    expect(html).toContain("Corrigir informação")
  })

  it("mantém Corrigir informação na ficha comunitária sem dono (negativo do dono)", () => {
    const html = renderizar(clienteComFicha(negocio({ reivindicado: false, podePedir: false })))
    expect(html).toContain("Corrigir informação")
  })
})

describe("ficha: foto com descrição e contatos", () => {
  it("a descrição da API chega ao alt da foto e some quando ausente", () => {
    const comDescricao = renderizar(
      clienteComFicha(
        negocio({
          foto: "https://exemplo.invalid/foto.jpg",
          fotoDescricao: "Fachada da loja",
        }),
      ),
    )
    expect(comDescricao).toContain('alt="Fachada da loja"')

    const semDescricao = renderizar(
      clienteComFicha(negocio({ foto: "https://exemplo.invalid/foto.jpg", fotoDescricao: null })),
    )
    expect(semDescricao).toContain('alt=""')
  })

  it("sem telefone não oferece WhatsApp; com celular oferece o botão de revisar", () => {
    const semTelefone = renderizar(clienteComFicha(negocio({ telefone: null })))
    expect(semTelefone).toContain("Este negócio ainda não informou telefone.")
    expect(semTelefone).not.toContain("Chamar no WhatsApp")

    const comTelefone = renderizar(clienteComFicha(negocio({ telefone: "+5592988887777" })))
    expect(comTelefone).toContain("Chamar no WhatsApp")
    expect(comTelefone).toContain("(92) 98888-7777")
  })

  it("visitante não vê telefone nem ação de chamar e recebe o convite para entrar", () => {
    const cliente = clienteComFicha(
      negocio({ telefone: "+5592988887777", telefoneSecundario: "+559233334444" }),
    )
    cliente.setQueryData(CHAVE_DA_SESSAO, { estado: "visitante" })
    const html = renderizar(cliente)
    expect(html).toContain("Entre na sua conta para ver o contato deste negócio.")
    expect(html).not.toContain("Chamar no WhatsApp")
    expect(html).not.toContain("Ligar para o negócio")
    expect(html).not.toContain("98888-7777")
    expect(html).not.toContain("3333-4444")
  })
})

describe("ficha: leitura sem conexão, pausa, 503, 403 e 404", () => {
  it("consulta pausada sem cache mostra sem conexão com tentativa manual", () => {
    onlineManager.setOnline(false)
    const cliente = clienteDeTela()
    const chave = chaveDaFicha(CONTA, ID)
    const query = cliente.getQueryCache().build(cliente, { queryKey: chave })
    query.setState({ status: "pending", fetchStatus: "paused", data: undefined, error: null })
    const html = renderizar(cliente)
    expect(html).toContain("Sem conexão")
    expect(html).toContain("Tentar de novo")
  })

  it("erro de rede pede tentativa manual e não promete reenvio automático", () => {
    const html = renderizar(comErro(new FalhaDaApi("rede", 0)))
    expect(html).toContain("Sem conexão")
    expect(html).toContain("Confira a internet e tente de novo.")
    expect(html).not.toContain("sai sozinho quando a internet voltar")
  })

  it("503 aparece como serviço indisponível", () => {
    const html = renderizar(comErro(new FalhaDaApi("indisponivel", 503)))
    expect(html).toContain("Serviço indisponível")
  })

  it("403 vira sem permissão com o motivo da cidade", () => {
    const html = renderizar(comErro(new FalhaDaApi("recusado", 403, "sem-cidade")))
    expect(html).toContain("Não foi possível abrir este negócio")
    expect(html).toContain("Escolha a sua cidade para ver os negócios de lá.")
  })

  it("404 vira negócio indisponível com caminho de volta", () => {
    const html = renderizar(comErro(new FalhaDaApi("nao-encontrado", 404)))
    expect(html).toContain("Negócio indisponível")
    expect(html).toContain("Ver negócios")
  })
})

function comFichaEErro(dados: Negocio, erro: Error): QueryClient {
  const cliente = clienteComFicha(dados)
  const query = cliente.getQueryCache().find({
    queryKey: chaveDaFicha(CONTA, ID),
    exact: true,
  })
  if (query === undefined) throw new Error("consulta da ficha não existe")
  query.setState({
    status: "error",
    error: erro,
    errorUpdatedAt: Date.now(),
    fetchStatus: "idle",
  })
  return cliente
}

describe("ficha: releitura com erro mantém a ficha nas falhas comuns", () => {
  it("erro de rede com ficha em cache mantém o conteúdo e avisa", () => {
    const html = renderizar(comFichaEErro(negocio(), new FalhaDaApi("rede", 0)))
    expect(html).toContain("Climatiza")
    expect(html).toContain("Não foi possível atualizar o negócio.")
    expect(html).toContain("Confira a internet e tente de novo.")
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("Negócio indisponível")
  })

  it("503 com ficha em cache mantém o conteúdo e diz que o serviço está indisponível", () => {
    const html = renderizar(comFichaEErro(negocio(), new FalhaDaApi("indisponivel", 503)))
    expect(html).toContain("Climatiza")
    expect(html).toContain("Não foi possível atualizar o negócio.")
    expect(html).toContain("O serviço está indisponível agora.")
    expect(html).toContain("Tentar de novo")
  })

  it("400 com ficha em cache também mantém o que já estava na tela", () => {
    const html = renderizar(comFichaEErro(negocio(), new FalhaDaApi("invalido", 400)))
    expect(html).toContain("Climatiza")
    expect(html).toContain("Não foi possível atualizar o negócio.")
  })

  it("401 com ficha em cache troca para a tela de sessão e sem permissão", () => {
    const html = renderizar(comFichaEErro(negocio(), new FalhaDaApi("sem-sessao", 401)))
    expect(html).toContain("Não foi possível abrir este negócio")
    expect(html).toContain("Sua sessão expirou")
    expect(html).not.toContain("Climatiza")
  })

  it("403 com ficha em cache troca para a tela de sem permissão", () => {
    const html = renderizar(comFichaEErro(negocio(), new FalhaDaApi("recusado", 403, "sem-cidade")))
    expect(html).toContain("Não foi possível abrir este negócio")
    expect(html).toContain("Escolha a sua cidade para ver os negócios de lá.")
    expect(html).not.toContain("Climatiza")
  })

  it("404 com ficha em cache troca para negócio indisponível", () => {
    const html = renderizar(comFichaEErro(negocio(), new FalhaDaApi("nao-encontrado", 404)))
    expect(html).toContain("Negócio indisponível")
    expect(html).toContain("Ver negócios")
    expect(html).not.toContain("Climatiza")
  })
})

describe("ficha: decisão de tela para cada estado", () => {
  it("só 401/403/404 trocam a tela quando já há dado (negativo para as demais)", async () => {
    const { telaDaFicha } = await import("@/src/negocios/ficha")
    const dados = negocio()
    expect(
      telaDaFicha({
        idValido: true,
        data: dados,
        isError: true,
        error: new FalhaDaApi("rede", 0),
        fetchStatus: "idle",
      }),
    ).toMatchObject({ tipo: "ficha", aviso: expect.any(FalhaDaApi) })
    expect(
      telaDaFicha({
        idValido: true,
        data: dados,
        isError: true,
        error: new FalhaDaApi("sem-sessao", 401),
        fetchStatus: "idle",
      }).tipo,
    ).toBe("falha")
    expect(
      telaDaFicha({
        idValido: true,
        data: dados,
        isError: true,
        error: new FalhaDaApi("nao-encontrado", 404),
        fetchStatus: "idle",
      }).tipo,
    ).toBe("indisponivel")
    expect(
      telaDaFicha({
        idValido: true,
        data: undefined,
        isError: true,
        error: new FalhaDaApi("rede", 0),
        fetchStatus: "idle",
      }).tipo,
    ).toBe("falha")
    expect(
      telaDaFicha({
        idValido: true,
        data: undefined,
        isError: false,
        error: null,
        fetchStatus: "paused",
      }).tipo,
    ).toBe("sem-conexao")
    expect(
      telaDaFicha({
        idValido: false,
        data: dados,
        isError: false,
        error: null,
        fetchStatus: "idle",
      }).tipo,
    ).toBe("id-invalido")
  })
})
