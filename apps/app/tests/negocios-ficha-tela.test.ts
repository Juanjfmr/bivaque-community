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
    modos: [],
    pagamentos: [],
    fotos: [],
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

describe("ficha: aviso de pausa, como atende e pagamento", () => {
  it("Onde e quando diz a vila de quem mora nela, só quando o servidor manda a marca", () => {
    const endereco = "Vila Militar de Ajuricaba, São Lázaro, Manaus"
    const daVila = renderizar(clienteComFicha(negocio({ vila: "mora" })))
    expect(daVila).toContain("Onde e quando")
    expect(daVila).toContain(endereco)
    for (const outro of [negocio({ vila: "entrega" }), negocio()])
      expect(renderizar(clienteComFicha(outro))).not.toContain(endereco)
  })

  it("a vila aparece como fato só quando o servidor manda a marca", () => {
    expect(renderizar(clienteComFicha(negocio({ vila: "mora" })))).toContain(
      "Mora na Vila Ajuricaba",
    )
    expect(renderizar(clienteComFicha(negocio({ vila: "entrega" })))).toContain(
      "Entrega na Vila Ajuricaba",
    )
    expect(renderizar(clienteComFicha(negocio()))).not.toMatch(/vila/i)
  })

  it("mostra o aviso em curso, os modos e o pagamento informados", () => {
    const html = renderizar(
      clienteComFicha(
        negocio({
          modos: ["em_casa", "codigo_novo"],
          pagamentos: ["pix", "credito"],
          pausa: { hoje: true, voltaEm: "2027-01-10" },
        }),
      ),
    )
    expect(html).toContain("De férias")
    expect(html).toContain("volta em 10 de janeiro")
    expect(html).toContain("Atende em casa")
    expect(html).toContain("Pix e Cartão de crédito")
    expect(html).not.toContain("codigo_novo")
  })

  it("sem dado, nenhum bloco aparece; hoje fala conforme o tipo de negócio", () => {
    const vazia = renderizar(clienteComFicha(negocio()))
    expect(vazia).not.toContain("Como atende")
    expect(vazia).not.toContain("Pagamento")
    const pausa = { hoje: true, voltaEm: null }
    expect(renderizar(clienteComFicha(negocio({ pausa })))).toContain("Não atende hoje")
    expect(renderizar(clienteComFicha(negocio({ pausa, categoria: "pets" })))).toContain(
      "Fechado hoje",
    )
  })
})

describe("ficha: cuidar da página conforme quem lê", () => {
  it("quem é dono edita e pede remoção, sem o convite para assumir", () => {
    const html = renderizar(clienteComFicha(negocio({ reivindicado: true, podePedir: false })))
    expect(html).toContain("Completar a página")
    expect(html).toContain("Pedir remoção")
    expect(html).not.toContain("É seu negócio?")
    expect(html).toContain("Informações do dono do negócio.")
  })

  it("os outros leem o convite, com ou sem dono na página (negativo do dono)", () => {
    for (const partes of [
      { reivindicado: true, podePedir: true },
      { reivindicado: false, podePedir: false },
    ]) {
      const html = renderizar(clienteComFicha(negocio(partes)))
      expect(html).toContain("É seu negócio?")
      expect(html).toContain("Assumir, corrigir ou remover o negócio")
      expect(html).not.toContain("Completar a página")
    }
  })

  it("página sem foto, texto nem serviço convida o dono e não inventa conteúdo", () => {
    const html = renderizar(clienteComFicha(negocio({ reivindicado: false, descricao: null })))
    expect(html).toContain("Coloque fotos, horário e o que você faz em poucos minutos")
    expect(html).not.toContain("O que faz")
  })
})

describe("ficha: preço que ninguém informou", () => {
  it("Sob consulta só aparece quando o dono montou a lista", () => {
    const servicos = [
      { id: "s1", titulo: "Limpeza", descricao: null, precoCentavos: null },
      { id: "s2", titulo: "Instalação", descricao: null, precoCentavos: 15_000 },
    ]
    const comDono = renderizar(clienteComFicha(negocio({ servicos, reivindicado: true })))
    expect(comDono).toContain("Sob consulta")
    const semDono = renderizar(clienteComFicha(negocio({ servicos, reivindicado: false })))
    expect(semDono).not.toContain("Sob consulta")
    expect(semDono).toContain("150,00")
  })
})

describe("ficha: foto com descrição e contatos", () => {
  it("mostra a galeria com o contador e deixa as fotos além da segunda para depois", () => {
    const fotos = Array.from({ length: 27 }, (_, i) => ({
      url: `https://exemplo.invalid/${i}.jpg`,
      descricao: null,
    }))
    const html = renderizar(clienteComFicha(negocio({ fotos })))
    expect(html).toContain("1 / 27")
    expect(html.match(/loading="lazy"/g)).toHaveLength(25)
  })

  it("a descrição da API chega ao alt da foto e some quando ausente", () => {
    const comDescricao = renderizar(
      clienteComFicha(
        negocio({
          fotos: [{ url: "https://exemplo.invalid/foto.jpg", descricao: "Fachada da loja" }],
        }),
      ),
    )
    expect(comDescricao).toContain('alt="Fachada da loja"')

    const semDescricao = renderizar(
      clienteComFicha(
        negocio({ fotos: [{ url: "https://exemplo.invalid/foto.jpg", descricao: null }] }),
      ),
    )
    expect(semDescricao).toContain('alt=""')
  })

  it("sem telefone não oferece WhatsApp; com celular oferece a mensagem pronta", () => {
    const semTelefone = renderizar(clienteComFicha(negocio({ telefone: null })))
    expect(semTelefone).toContain("Este negócio ainda não informou telefone.")
    expect(semTelefone).not.toContain("Chamar no WhatsApp")

    const comTelefone = renderizar(clienteComFicha(negocio({ telefone: "+5592988887777" })))
    expect(comTelefone).toContain("Chamar no WhatsApp")
    expect(comTelefone).toContain("Oi! Vi seu contato no Bivaque.")
    expect(comTelefone).not.toContain("(92) 98888-7777")

    const doisNumeros = renderizar(
      clienteComFicha(negocio({ telefone: "+5592988887777", telefoneSecundario: "+559233334444" })),
    )
    expect(doisNumeros).toContain("(92) 98888-7777")
    expect(doisNumeros).toContain("(92) 3333-4444")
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
