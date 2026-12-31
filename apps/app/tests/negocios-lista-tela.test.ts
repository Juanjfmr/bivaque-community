import {
  InfiniteQueryObserver,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { ListaDeNegocios as ListaDaApi, ResumoDoNegocio } from "@/lib/dados/negocios"
import { ProvedorDeAvisos } from "@/src/ds"
import { chaveDaLista, opcoesDaLista } from "@/src/negocios/consulta"
import { deveBuscarProximaPagina } from "@/src/negocios/paginacao"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { ListaDeNegocios } from "@/src/telas/negocios/Lista"

const CONTA = "a".repeat(32)

const tela = vi.hoisted(() => ({
  localizacao: {
    pathname: "/negocios",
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

function resumo(partes: Partial<ResumoDoNegocio> & { id: string; nome: string }): ResumoDoNegocio {
  return {
    categoria: "assistencia_tecnica",
    categoriaNome: "Assistência técnica",
    descricao: null,
    reivindicado: false,
    indicacoes: 0,
    ...partes,
  }
}

function pagina(partes: Partial<ListaDaApi> = {}): ListaDaApi {
  return {
    negocios: [],
    categorias: [
      { id: "assistencia_tecnica", nome: "Assistência técnica" },
      { id: "casa_e_reformas", nome: "Casa e reformas" },
    ],
    cidade: "Cidade Nova",
    proximo: null,
    comFotos: 0,
    ...partes,
  }
}

function clienteComPaginas(
  paginas: readonly ListaDaApi[],
  categoria: string | null = null,
): QueryClient {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  cliente.setQueryData(chaveDaLista(CONTA, categoria), {
    pages: [...paginas],
    pageParams: paginas.map(() => null),
  })
  return cliente
}

function renderizar(cliente: QueryClient, opcoes?: { aoLado?: boolean }): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(ProvedorDeAvisos, null, createElement(ListaDeNegocios, opcoes ?? {})),
    ),
  )
}

function estadoDeErro(cliente: QueryClient, erro: Error, comErroDeProxima = false): void {
  const chave = chaveDaLista(CONTA, null)
  const query = cliente.getQueryCache().find({ queryKey: chave, exact: true })
  if (query === undefined) throw new Error("consulta da lista não existe")
  query.setState({
    status: "error",
    error: erro,
    errorUpdatedAt: Date.now(),
    fetchStatus: "idle",
    ...(comErroDeProxima ? { fetchMeta: { fetchMore: { direction: "forward" as const } } } : {}),
  })
}

beforeEach(() => {
  fixarEscopoDaConta(CONTA)
  tela.localizacao = { pathname: "/negocios", search: {}, searchStr: "", state: {} }
  tela.navegar.mockClear()
  tela.voltar.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  onlineManager.setOnline(true)
})

function clienteDeTela(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
}

describe("lista: o filtro da vila", () => {
  const vizinho = resumo({ id: "n1", nome: "Do Vizinho", vila: "mora" })
  const deFora = resumo({ id: "n2", nome: "Climatiza" })

  it("quem recebe as marcas tem o chip, e ele recorta a lista", () => {
    const cliente = clienteComPaginas([pagina({ negocios: [vizinho, deFora] })])
    expect(renderizar(cliente)).toContain("Vila Ajuricaba")
    tela.localizacao.search = { vila: "1" }
    const html = renderizar(cliente)
    expect(html).toContain("Negócios na Vila Ajuricaba")
    expect(html).toContain("Do Vizinho")
    expect(html).not.toContain("Climatiza")
  })

  it("quem é de fora não vê chip, nem com o parâmetro no endereço (negativo)", () => {
    const cliente = clienteComPaginas([pagina({ negocios: [deFora] })])
    const semParametro = renderizar(cliente)
    tela.localizacao.search = { vila: "1" }
    expect(renderizar(cliente)).toBe(semParametro)
    expect(semParametro).toContain("Climatiza")
    expect(semParametro).not.toMatch(/vila/i)
  })
})

describe("lista: busca e salvos não declaram vazio antes do cursor", () => {
  it("com busca e cursor, mostra que ainda carrega, e não o vazio", () => {
    const cliente = clienteComPaginas([
      pagina({
        negocios: [resumo({ id: "n1", nome: "Climatiza" })],
        proximo: "cursor-2",
      }),
    ])
    tela.localizacao.search = { q: "chaveiro" }
    const html = renderizar(cliente)
    expect(html).toContain("Carregando os negócios")
    expect(html).not.toContain("Nenhum negócio com esses filtros")
    expect(html).not.toContain("Mostrando")
  })

  it("o vazio definitivo só aparece quando o cursor acabou", () => {
    const cliente = clienteComPaginas([
      pagina({
        negocios: [resumo({ id: "n1", nome: "Climatiza" })],
        proximo: null,
      }),
    ])
    tela.localizacao.search = { q: "chaveiro" }
    const html = renderizar(cliente)
    expect(html).toContain("Nenhum negócio com esses filtros")
    expect(html).not.toContain("Carregando os negócios")
  })

  it("sem filtro também espera a cidade inteira, porque a ordem depende dela", () => {
    const html = renderizar(
      clienteComPaginas([
        pagina({ negocios: [resumo({ id: "n1", nome: "Climatiza" })], proximo: "cursor-2" }),
      ]),
    )
    expect(html).toContain("Carregando os negócios")
    expect(html).not.toContain("1 negócio")
  })

  it("falha no meio mostra resultado parcial identificado e Tentar de novo", () => {
    const cliente = clienteComPaginas([
      pagina({
        negocios: [resumo({ id: "n1", nome: "Climatiza" })],
        proximo: "cursor-2",
      }),
    ])
    tela.localizacao.search = { q: "climatiza" }
    estadoDeErro(cliente, new FalhaDaApi("rede", 0), true)
    const html = renderizar(cliente)
    expect(html).toContain("Resultado parcial")
    expect(html).toContain("Tentar de novo")
    expect(html).toContain("Climatiza")
    expect(html).not.toContain("Nenhum negócio com esses filtros")
  })
})

describe("lista: Quem já chamou, conta", () => {
  const nota = (n: number, bairro: string | null = null) =>
    resumo({ id: `n${n}`, nome: `Negócio ${n}`, nota: { texto: `Frase ${n}`, bairro } })

  it("mostra até três frases com a família, sem nome de quem escreveu", () => {
    const tudo = renderizar(
      clienteComPaginas([pagina({ negocios: [nota(1, "Centro"), nota(2), nota(3), nota(4)] })]),
    )
    /* a lista logo abaixo também mostra a frase de cada negócio */
    const html = tudo.slice(tudo.indexOf("Quem já chamou"), tudo.indexOf("Todos em"))
    expect(html).toContain("Quem já chamou, conta")
    expect(html).toContain("“Frase 1”")
    expect(html).toContain("Família de Centro")
    expect(html).toContain("Uma família de Cidade Nova")
    expect(html).toContain("“Frase 3”")
    expect(html).not.toContain("“Frase 4”")
  })

  it("some sem frase e com filtro", () => {
    const semNota = [pagina({ negocios: [resumo({ id: "n1", nome: "Climatiza" })] })]
    expect(renderizar(clienteComPaginas(semNota))).not.toContain("Quem já chamou")
    tela.localizacao.search = { q: "negócio" }
    expect(renderizar(clienteComPaginas([pagina({ negocios: [nota(1)] })]))).not.toContain(
      "Quem já chamou",
    )
  })
})

describe("lista: filtros, fotos e ordem", () => {
  const comum = { categoria: "assistencia_tecnica", categoriaNome: "Assistência técnica" }
  const lista = () =>
    clienteComPaginas([
      pagina({
        negocios: [
          resumo({ ...comum, id: "n1", nome: "Alfa", bairros: ["Centro"], completo: 1 }),
          resumo({
            ...comum,
            id: "n2",
            nome: "Beta",
            bairros: ["Flores"],
            completo: 12,
            foto: "b.jpg",
          }),
        ],
      }),
    ])

  it("a barra tem Filtros, Categoria, Com fotos e Bairro, sem Salvos", () => {
    const html = renderizar(lista())
    for (const chip of ["Filtros", "Categoria", "Com fotos", "Bairro"])
      expect(html).toContain(`>${chip}</span>`)
    expect(html).not.toContain(">Salvos</span>")
    tela.localizacao.search = { salvo: true }
    expect(renderizar(lista())).toContain(">Salvos</span>")
  })

  it("abre por Mais completos e muda a ordem pela URL", () => {
    const ordem = (html: string) =>
      html.indexOf('data-negocio="n2"') < html.indexOf('data-negocio="n1"')
    const padrao = renderizar(lista())
    expect(padrao).toContain("Ordenar por: Mais completos")
    expect(ordem(padrao)).toBe(true)
    tela.localizacao.search = { ordem: "nome" }
    expect(ordem(renderizar(lista()))).toBe(false)
  })

  it("mural leva a Ver todos com fotos; o filtro mostra só quem tem", () => {
    const quatro = ["a", "b", "c", "d"].map((id) => resumo({ id, nome: id, foto: `${id}.jpg` }))
    const html = renderizar(clienteComPaginas([pagina({ negocios: quatro })]))
    expect(html).toContain("Ver todos com fotos")
    expect(html).toContain("4 com fotos")
    tela.localizacao.search = { atende: "foto" }
    const filtrada = renderizar(lista())
    expect(filtrada).toContain('data-negocio="n2"')
    expect(filtrada).not.toContain('data-negocio="n1"')
  })

  it("sem resultado, oferece tirar o filtro que mais devolve", () => {
    tela.localizacao.search = { bairro: "Centro", atende: "foto" }
    const html = renderizar(lista())
    expect(html).toContain("Tire um destes para ver mais opções:")
    expect(html).toContain("Tirar Centro: 1 negócio")
  })

  it("lista longa desenha um trecho e oferece Ver mais", () => {
    const muitos = Array.from({ length: 60 }, (_, i) => resumo({ id: `n${i}`, nome: `N ${i}` }))
    const html = renderizar(clienteComPaginas([pagina({ negocios: muitos })]))
    expect(html.match(/data-negocio=/g)).toHaveLength(40)
    expect(html).toContain("60 negócios")
    expect(html).toContain("Ver mais")
  })
})

describe("lista: a linha mostra o trabalho e chama", () => {
  const linha = (partes: Partial<ResumoDoNegocio>) => {
    tela.localizacao.search = { q: "climatiza" }
    return renderizar(
      clienteComPaginas([
        pagina({ negocios: [resumo({ id: "n1", nome: "Climatiza", ...partes })] }),
      ]),
    )
  }

  it("traz três fotos com o total, bairro, famílias, frase e como atende", () => {
    const html = linha({
      foto: "1.jpg",
      fotosDaLinha: ["1.jpg", "2.jpg", "3.jpg"],
      totalFotos: 9,
      bairros: ["Centro"],
      modos: ["em_casa", "garantia", "emergencia"],
      indicacoes: 2,
      nota: { texto: "Veio no dia", bairro: null },
    })
    for (const parte of ["3.jpg", ">+6<", "Centro", "2 famílias indicam", "“Veio no dia"])
      expect(html).toContain(parte)
    expect(html).toContain("Atende em casa")
    expect(html).not.toContain("Atende emergência")
  })

  it("com vários bairros atendidos não escolhe um; sem foto usa as iniciais", () => {
    const html = linha({ bairros: ["Centro", "Flores"] })
    expect(html).not.toContain("Assistência técnica, Centro")
    expect(html).not.toContain("<img")
  })

  it("só quem tem WhatsApp público ganha o botão Chamar, e o número nunca está na lista", () => {
    expect(linha({ temWhatsApp: true })).toContain("Chamar Climatiza no WhatsApp")
    expect(linha({ temWhatsApp: false })).not.toContain("Chamar Climatiza")
    expect(linha({})).not.toContain("Chamar Climatiza")
  })
})

describe("lista: recusa de acesso vence o cache", () => {
  it("403 retira os resultados e ações mesmo com lista anterior em cache", () => {
    const cliente = clienteComPaginas([
      pagina({
        negocios: [resumo({ id: "n1", nome: "Climatiza", salvo: true })],
        proximo: "cursor-2",
      }),
    ])
    estadoDeErro(cliente, new FalhaDaApi("recusado", 403, "sem-cidade"))
    const html = renderizar(cliente)
    expect(html).toContain("Não foi possível abrir os negócios")
    expect(html).toContain("Escolha a sua cidade para ver os negócios de lá.")
    expect(html).not.toContain("Climatiza")
    expect(html).not.toContain("Remover dos salvos")
    expect(html).not.toContain("Ver mais")
  })

  it("401 vence o cache com a frase de sessão vencida", () => {
    const cliente = clienteComPaginas([
      pagina({ negocios: [resumo({ id: "n1", nome: "Climatiza" })], proximo: null }),
    ])
    estadoDeErro(cliente, new FalhaDaApi("sem-sessao", 401))
    const html = renderizar(cliente)
    expect(html).toContain("Não foi possível abrir os negócios")
    expect(html).toContain("Sua sessão expirou")
    expect(html).not.toContain("Climatiza")
  })
})

describe("lista: sem conexão, pausa e 503", () => {
  it("consulta pausada sem cache não fica no esqueleto e pede tentativa manual", () => {
    onlineManager.setOnline(false)
    const cliente = clienteDeTela()
    const chave = chaveDaLista(CONTA, null)
    const query = cliente.getQueryCache().build(cliente, { queryKey: chave })
    query.setState({ status: "pending", fetchStatus: "paused", data: undefined, error: null })
    const html = renderizar(cliente)
    expect(html).toContain("Sem conexão")
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("animate-pulse")
  })

  it("erro de rede pede tentativa manual, sem prometer envio automático", () => {
    const cliente = clienteDeTela()
    const chave = chaveDaLista(CONTA, null)
    const query = cliente.getQueryCache().build(cliente, { queryKey: chave })
    query.setState({
      status: "error",
      error: new FalhaDaApi("rede", 0),
      fetchStatus: "idle",
    })
    const html = renderizar(cliente)
    expect(html).toContain("Sem conexão")
    expect(html).toContain("Confira a internet e tente de novo.")
    expect(html).not.toContain("sai sozinho quando a internet voltar")
  })

  it("503 aparece como serviço indisponível", () => {
    const cliente = clienteDeTela()
    const chave = chaveDaLista(CONTA, null)
    const query = cliente.getQueryCache().build(cliente, { queryKey: chave })
    query.setState({
      status: "error",
      error: new FalhaDaApi("indisponivel", 503),
      fetchStatus: "idle",
    })
    const html = renderizar(cliente)
    expect(html).toContain("Serviço indisponível")
  })
})

function instalarFetch(paginas: readonly (Record<string, unknown> | "falha")[]) {
  const pedidos: string[] = []
  let emVoo = 0
  let maxEmVoo = 0
  const fetch = vi.fn(async (entrada: string | URL | Request) => {
    const url =
      typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url
    pedidos.push(url)
    emVoo += 1
    maxEmVoo = Math.max(maxEmVoo, emVoo)
    await new Promise((resolve) => setTimeout(resolve, 5))
    emVoo -= 1
    const indice = pedidos.length - 1
    const resposta = paginas[indice]
    if (resposta === undefined || resposta === "falha") throw new TypeError("rede fora")
    return new Response(JSON.stringify(resposta), { status: 200 })
  })
  vi.stubGlobal("fetch", fetch)
  return {
    fetch,
    pedidos,
    maxEmVoo: () => maxEmVoo,
  }
}

function corpoDaPagina(
  negocios: Record<string, unknown>[],
  proximo: string | null,
): Record<string, unknown> {
  return {
    negocios,
    categorias: [{ id: "assistencia_tecnica", nome: "Assistência técnica" }],
    cidade: "Cidade Nova",
    proximo,
  }
}

function jsonDe(negocio: ResumoDoNegocio): Record<string, unknown> {
  return {
    id: negocio.id,
    nome: negocio.nome,
    categoria: negocio.categoria,
    categoriaNome: negocio.categoriaNome,
    descricao: negocio.descricao,
    reivindicado: negocio.reivindicado,
    indicacoes: negocio.indicacoes,
    ...(negocio.salvo === undefined ? {} : { salvo: negocio.salvo }),
  }
}

describe("paginação automática pelo QueryClient real", () => {
  it("percorre uma página por vez até o cursor acabar", async () => {
    const primeiro = resumo({ id: "n1", nome: "Alfa" })
    const segundo = resumo({ id: "n2", nome: "Chaveiro Bom" })
    const terceiro = resumo({ id: "n3", nome: "Chaveiro Central" })
    const fetch = instalarFetch([
      corpoDaPagina([jsonDe(primeiro)], "c1"),
      corpoDaPagina([jsonDe(segundo)], "c2"),
      corpoDaPagina([jsonDe(terceiro)], null),
    ])
    const cliente = new QueryClient()
    const observador = new InfiniteQueryObserver(cliente, opcoesDaLista(CONTA, null))
    const cancelar = observador.subscribe((resultado) => {
      if (
        deveBuscarProximaPagina({
          temDados: resultado.data !== undefined,
          temMais: resultado.hasNextPage,
          buscandoProxima: resultado.isFetchingNextPage,
          erroProxima: resultado.isFetchNextPageError,
          pausada: resultado.fetchStatus === "paused",
          semPermissao: false,
        })
      ) {
        void observador.fetchNextPage()
      }
    })
    try {
      await vi.waitFor(() => {
        expect(observador.getCurrentResult().data?.pages.length).toBe(3)
        expect(observador.getCurrentResult().hasNextPage).toBe(false)
      })
      expect(fetch.fetch).toHaveBeenCalledTimes(3)
      expect(fetch.maxEmVoo()).toBe(1)
      expect(new URL(fetch.pedidos[0] ?? "", "http://x").searchParams.get("depois")).toBeNull()
      expect(new URL(fetch.pedidos[1] ?? "", "http://x").searchParams.get("depois")).toBe("c1")
      expect(new URL(fetch.pedidos[2] ?? "", "http://x").searchParams.get("depois")).toBe("c2")
    } finally {
      cancelar()
    }
  })

  it("falha no meio interrompe o percurso e deixa o resultado parcial na tela", async () => {
    const primeiro = resumo({ id: "n1", nome: "Climatiza" })
    instalarFetch([corpoDaPagina([jsonDe(primeiro)], "c1"), "falha"])
    const cliente = clienteDeTela()
    const observador = new InfiniteQueryObserver(cliente, opcoesDaLista(CONTA, null))
    const cancelar = observador.subscribe((resultado) => {
      if (
        deveBuscarProximaPagina({
          temDados: resultado.data !== undefined,
          temMais: resultado.hasNextPage,
          buscandoProxima: resultado.isFetchingNextPage,
          erroProxima: resultado.isFetchNextPageError,
          pausada: resultado.fetchStatus === "paused",
          semPermissao: false,
        })
      ) {
        void observador.fetchNextPage()
      }
    })
    await vi.waitFor(() => {
      expect(observador.getCurrentResult().isFetchNextPageError).toBe(true)
    })
    cancelar()
    expect(observador.getCurrentResult().data?.pages.length).toBe(1)
    expect(observador.getCurrentResult().hasNextPage).toBe(true)
    tela.localizacao.search = { q: "climatiza" }
    const html = renderizar(cliente)
    expect(html).toContain("Resultado parcial")
    expect(html).toContain("Tentar de novo")
    expect(html).toContain("Climatiza")
    expect(html).not.toContain("Nenhum negócio com esses filtros")
  })
})

describe("lista: botão de sugerir um negócio", () => {
  it("aparece na lista vazia e na lista com negócios", () => {
    const vazia = renderizar(clienteComPaginas([pagina()]))
    expect(vazia).toContain("Nenhum negócio ainda")
    expect(vazia).toContain("Indicar um negócio")

    const cheia = renderizar(
      clienteComPaginas([pagina({ negocios: [resumo({ id: "n1", nome: "Climatiza" })] })]),
    )
    expect(cheia).toContain("Climatiza")
    expect(cheia).toContain("Sugerir um negócio")
  })
})
