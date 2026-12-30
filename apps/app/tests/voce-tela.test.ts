import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { ProvedorDeAvisos } from "@/src/ds"
import { chaveDosSalvos } from "@/src/guia/consulta"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"
import { Contribuicoes } from "@/src/telas/voce/Contribuicoes"
import { EditarPerfil } from "@/src/telas/voce/EditarPerfil"
import { Privacidade } from "@/src/telas/voce/Privacidade"
import { Resumo } from "@/src/telas/voce/Resumo"
import { Salvos } from "@/src/telas/voce/Salvos"
import {
  chaveDaAfiliacao,
  chaveDasMinhasIndicacoes,
  chaveDasMinhasPerguntas,
  chaveDasMinhasSugestoes,
  chaveDasPerguntasSalvas,
  chaveDaVerificacao,
  chaveDoAvatar,
  chaveDoBairro,
  chaveDoBairroDoPerfil,
  chaveDoPerfil,
  chaveDosDesapegosSalvos,
  chaveDosMeusDesapegos,
  chaveDosNegociosSalvos,
} from "@/src/voce/consulta"
import { guardarRascunhoDoPerfil, limparRascunhosDoPerfil } from "@/src/voce/rascunho-perfil"

const CONTA = "a".repeat(32)

const tela = vi.hoisted(() => ({
  localizacao: {
    pathname: "/voce",
    search: {} as Readonly<Record<string, unknown>>,
    searchStr: "",
    state: {} as unknown,
  },
  navegar: vi.fn(),
}))

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => tela.localizacao,
  useNavigate: () => tela.navegar,
  useRouter: () => ({ history: { back: vi.fn(), canGoBack: () => true }, navigate: tela.navegar }),
  Outlet: () => null,
}))

const PERFIL = {
  perfil: {
    nome: "Ana Souza",
    bio: "Mãe de dois",
    cidade: { id: "00000000-0000-4000-8000-000000000001", nome: "Manaus" },
    outbound: null,
    localizacao: { cep: "69000-000", definida: true },
    distanciaDisponivel: false,
  },
  contagens: { salvos: 0, anuncios: 0, perguntas: 0, grupos: 0 },
  conta: { exclusaoPendente: false },
}
const VERIFICACAO_2 = {
  status: "verified",
  membroDaCidade: true,
  documento: "approved",
  nivel: 2,
}
const VERIFICACAO_1 = {
  status: "verified",
  membroDaCidade: true,
  documento: "none",
  nivel: 1,
}
const VERIFICACAO_1_ANALISE = {
  status: "verified",
  membroDaCidade: true,
  documento: "in_review",
  nivel: 1,
}
const AVATAR = { temFoto: true, url: "https://exemplo.invalid/foto.jpg" }
const BAIRRO = { cidade: "Manaus", bairro: "Centro", lido: true }

function clienteDeTela(nivel: 0 | 1 | 2 = 1): QueryClient {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
  cliente.setQueryData(CHAVE_DA_SESSAO, { estado: "conta", escopo: CONTA, nivel })
  return cliente
}

function renderizar(cliente: QueryClient, elemento: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(ProvedorDeAvisos, null, elemento),
    ),
  )
}

function falhar(cliente: QueryClient, queryKey: readonly unknown[], erro: unknown) {
  const consulta = cliente.getQueryCache().build(cliente, { queryKey })
  consulta.setState({ status: "error", error: erro as Error, fetchStatus: "idle", data: undefined })
}

function anuncio(partes: Partial<Record<string, unknown>> = {}) {
  return {
    id: "anuncio-1",
    tipo: "item",
    titulo: "Estante ativa",
    descricao: null,
    precoCents: 30000,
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
    criadoEm: "2026-12-01T12:00:00.000Z",
    localizacaoPublica: "aproximada",
    cep: null,
    retirada: null,
    disponivelAte: null,
    doado: false,
    ...partes,
  }
}

beforeEach(() => {
  fixarEscopoDaConta(CONTA)
  tela.localizacao = { pathname: "/voce", search: {}, searchStr: "", state: {} }
  tela.navegar.mockClear()
  limparRascunhosDoPerfil()
})

afterEach(() => {
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
})

describe("tela Você (resumo)", () => {
  it("mostra nome, foto, cidade e bairro, conta confirmada e os caminhos da conta", () => {
    const cliente = clienteDeTela(2)
    cliente.setQueryData(chaveDoPerfil(CONTA), PERFIL)
    cliente.setQueryData(chaveDoAvatar(CONTA), AVATAR)
    cliente.setQueryData(chaveDoBairro(CONTA), BAIRRO)
    cliente.setQueryData(chaveDaVerificacao(CONTA), VERIFICACAO_2)
    const html = renderizar(cliente, createElement(Resumo))
    expect(html).toContain("Ana Souza")
    expect(html).toContain("Centro, Manaus")
    expect(html).toContain("https://exemplo.invalid/foto.jpg")
    expect(html).toContain("Conta confirmada")
    for (const caminho of [
      "Editar perfil",
      "Chave Familiar",
      "Alguém em casa tem um negócio?",
      "Vai mudar de cidade?",
      "Conversas",
      "Preferências de aviso",
      "Pessoas bloqueadas",
      "Força e unidade",
      "Ajuda",
      "Documentos",
      "Sair da conta",
      "Excluir conta",
      "Ajustes",
    ]) {
      expect(html, caminho).toContain(caminho)
    }
    for (const fora of ["Minhas contribuições", "Guia da cidade"]) {
      expect(html, fora).not.toContain(fora)
    }
    expect(html).not.toContain("Confirmar que sou militar")
    expect(html).not.toContain("e-mail funcional")
  })

  it("nível 1 sem documento oferece confirmar o vínculo como próximo passo", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDoPerfil(CONTA), PERFIL)
    cliente.setQueryData(chaveDoAvatar(CONTA), { temFoto: false, url: null })
    cliente.setQueryData(chaveDoBairro(CONTA), BAIRRO)
    cliente.setQueryData(chaveDaVerificacao(CONTA), VERIFICACAO_1)
    const html = renderizar(cliente, createElement(Resumo))
    expect(html).toContain("Primeiro acesso, com CPF")
    expect(html).toContain("Confirmar que sou militar")
    expect(html).not.toContain("Conta confirmada")
  })

  it("documento em análise leva à situação, sem oferecer novo envio", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDoPerfil(CONTA), PERFIL)
    cliente.setQueryData(chaveDaVerificacao(CONTA), VERIFICACAO_1_ANALISE)
    const html = renderizar(cliente, createElement(Resumo))
    expect(html).toContain("em análise")
    expect(html).toContain("Ver como está")
    expect(html).not.toContain("Confirmar que sou militar")
  })

  it("documento recusado diz o que houve e pede outro", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDoPerfil(CONTA), PERFIL)
    cliente.setQueryData(chaveDaVerificacao(CONTA), {
      ...VERIFICACAO_1,
      documento: "needs_replacement",
    })
    const html = renderizar(cliente, createElement(Resumo))
    expect(html).toContain("Seu documento foi recusado")
    expect(html).toContain("Enviar outro documento")
  })

  it("403 oferece saída real (Início) e 401 oferece Entrar", () => {
    const cliente = clienteDeTela(1)
    falhar(cliente, chaveDoPerfil(CONTA), new FalhaDaApi("recusado", 403))
    const negado = renderizar(cliente, createElement(Resumo))
    expect(negado).toContain("Não foi possível abrir o seu perfil")
    expect(negado).toContain("Ir para o Início")
    expect(negado).not.toContain("Tentar de novo")

    const cliente401 = clienteDeTela(1)
    falhar(cliente401, chaveDoPerfil(CONTA), new FalhaDaApi("sem-sessao", 401))
    const semSessao = renderizar(cliente401, createElement(Resumo))
    expect(semSessao).toContain("Entrar")
    expect(semSessao).not.toContain("Ir para o Início")
  })

  it("sem conexão mostra o estado próprio; 503 mostra erro com tentar de novo", () => {
    onlineManager.setOnline(false)
    const cliente = clienteDeTela(1)
    const consulta = cliente.getQueryCache().build(cliente, { queryKey: chaveDoPerfil(CONTA) })
    consulta.setState({ status: "pending", fetchStatus: "paused", data: undefined, error: null })
    const pausada = renderizar(cliente, createElement(Resumo))
    expect(pausada).toContain("Sem conexão")
    expect(pausada).toContain("Tentar de novo")
    onlineManager.setOnline(true)

    const cliente503 = clienteDeTela(1)
    falhar(cliente503, chaveDoPerfil(CONTA), new FalhaDaApi("indisponivel", 503))
    const erro = renderizar(cliente503, createElement(Resumo))
    expect(erro).toContain("Não carregou seu perfil")
    expect(erro).toContain("O serviço está indisponível agora")
    expect(erro).toContain("Tentar de novo")
  })

  it("erro na verificação não derruba o perfil: mostra tentar de novo no bloco", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDoPerfil(CONTA), PERFIL)
    falhar(cliente, chaveDaVerificacao(CONTA), new FalhaDaApi("indisponivel", 503))
    const html = renderizar(cliente, createElement(Resumo))
    expect(html).toContain("Ana Souza")
    expect(html).toContain("O serviço está indisponível agora")
    expect(html).toContain("Tentar de novo")
  })
})

function paginas(chave: string, itens: readonly unknown[]) {
  return {
    pages: [{ [chave]: itens, categorias: [], cidade: "Manaus", proximo: null, resolvidas: 0 }],
    pageParams: [null],
  }
}

describe("o que você publicou, salvos e seguidas no resumo", () => {
  function comPerfil(): QueryClient {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDoPerfil(CONTA), PERFIL)
    cliente.setQueryData(chaveDaVerificacao(CONTA), VERIFICACAO_1)
    cliente.setQueryData(chaveDasMinhasPerguntas(CONTA), paginas("perguntas", []))
    cliente.setQueryData(chaveDosMeusDesapegos(CONTA), paginas("anuncios", []))
    cliente.setQueryData(chaveDasMinhasIndicacoes(CONTA), [])
    cliente.setQueryData(chaveDosNegociosSalvos(CONTA), paginas("negocios", []))
    cliente.setQueryData(chaveDosDesapegosSalvos(CONTA), paginas("anuncios", []))
    cliente.setQueryData(chaveDasPerguntasSalvas(CONTA), [])
    return cliente
  }

  it("quem ainda não publicou nem salvou recebe o convite e o caminho", () => {
    const html = renderizar(comPerfil(), createElement(Resumo))
    expect(html).toContain("Quem você indicaria?")
    expect(html).not.toContain("O que você publicou")
    expect(html).toContain("Guarde um negócio ou um desapego e ele fica aqui.")
    expect(html).not.toContain("Perguntas que você segue")
  })

  it('"Ver salvos" só aparece quando há algo guardado, também do Guia ou pergunta', () => {
    const cliente = comPerfil()
    cliente.setQueryData(chaveDosSalvos(CONTA), [])
    expect(renderizar(cliente, createElement(Resumo))).not.toContain("Ver salvos")

    const comGuia = comPerfil()
    comGuia.setQueryData(chaveDosSalvos(CONTA), [{ id: "g1" }])
    expect(renderizar(comGuia, createElement(Resumo))).toContain("Ver salvos")

    const comPergunta = comPerfil()
    comPergunta.setQueryData(chaveDasPerguntasSalvas(CONTA), [
      { id: "p1", titulo: "Quem faz frete?", assunto: "Mudança", resolvida: false },
    ])
    expect(renderizar(comPergunta, createElement(Resumo))).toContain("Ver salvos")
  })

  it("mostra só os três mais novos, do mais novo para o mais antigo", () => {
    const cliente = comPerfil()
    cliente.setQueryData(
      chaveDosMeusDesapegos(CONTA),
      paginas("anuncios", [
        anuncio({ id: "a1", titulo: "Berço", criadoEm: "2026-12-20T12:00:00.000Z" }),
        anuncio({ id: "a2", titulo: "Bem antigo", criadoEm: "2026-10-01T12:00:00.000Z" }),
      ]),
    )
    cliente.setQueryData(chaveDasMinhasIndicacoes(CONTA), [
      { id: "i1", dia: "2026-12-22", negocioId: "n1", negocio: "Climatiza" },
      { id: "i2", dia: "2026-12-10", negocioId: "n2", negocio: "Costura da Lia" },
    ])
    const html = renderizar(cliente, createElement(Resumo))
    expect(html).toContain("O que você publicou")
    expect(html).not.toContain("Quem você indicaria?")
    const ordem = ["Climatiza", "Berço", "Costura da Lia"].map((nome) => html.indexOf(nome))
    expect(ordem.every((posicao) => posicao > 0)).toBe(true)
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem)
    expect(html).not.toContain("Bem antigo")
  })

  it("leitura recusada não vira convite de quem nunca publicou", () => {
    const cliente = comPerfil()
    falhar(cliente, chaveDasMinhasPerguntas(CONTA), new FalhaDaApi("indisponivel", 503))
    falhar(cliente, chaveDosNegociosSalvos(CONTA), new FalhaDaApi("indisponivel", 503))
    const html = renderizar(cliente, createElement(Resumo))
    expect(html).toContain("Não foi possível carregar tudo o que você publicou.")
    expect(html).not.toContain("Quem você indicaria?")
    expect(html).toContain("Não foi possível carregar tudo o que você salvou.")
    expect(html).not.toContain("Guarde um negócio")
  })

  it("salvos com foto e botão de tirar; o que acabou de sair não aparece", () => {
    const cliente = comPerfil()
    cliente.setQueryData(
      chaveDosDesapegosSalvos(CONTA),
      paginas("anuncios", [
        anuncio({ id: "a1", titulo: "Sofá salvo", salvo: true }),
        anuncio({ id: "a2", titulo: "Já tirado", salvo: false }),
      ]),
    )
    cliente.setQueryData(chaveDasPerguntasSalvas(CONTA), [
      { id: "q1", titulo: "Pediatra bom?", assunto: "Saúde", criadaEm: "", resolvida: false },
    ])
    const html = renderizar(cliente, createElement(Resumo))
    expect(html).toContain("Sofá salvo")
    expect(html).toContain("Remover dos salvos")
    expect(html).not.toContain("Já tirado")
    expect(html).toContain("Perguntas que você segue")
    expect(html).toContain("Pediatra bom?")
  })
})

describe("o que as outras famílias veem", () => {
  function abrir(afiliacao: Record<string, unknown>, nivel: 1 | 2 = 2): string {
    const cliente = clienteDeTela(nivel)
    cliente.setQueryData(chaveDoPerfil(CONTA), PERFIL)
    cliente.setQueryData(chaveDaVerificacao(CONTA), nivel === 2 ? VERIFICACAO_2 : VERIFICACAO_1)
    cliente.setQueryData(chaveDoBairro(CONTA), BAIRRO)
    cliente.setQueryData(chaveDaAfiliacao(CONTA), {
      armedForce: "exercito",
      om: "1º Batalhão",
      armedForceVisible: false,
      omVisible: false,
      ...afiliacao,
    })
    return renderizar(cliente, createElement(Privacidade))
  }

  it("mostra nome, apresentação e cidade; bairro, CEP, Força e OM desligadas ficam fora", () => {
    const html = abrir({})
    for (const visivel of ["Ana Souza", "Mãe de dois", "Manaus", "Conta confirmada"]) {
      expect(html, visivel).toContain(visivel)
    }
    for (const privado of ["Centro", "69000-000", "Exército", "1º Batalhão"]) {
      expect(html, privado).not.toContain(privado)
    }
    expect(html).toContain("Não aparecem para ninguém")
  })

  it("só a chave ligada aparece, com quem pode ver", () => {
    const html = abrir({ armedForceVisible: true })
    expect(html).toContain("Exército")
    expect(html).not.toContain("1º Batalhão")
    expect(html).toContain("membros da sua cidade com a conta confirmada")
    expect(abrir({ omVisible: true })).not.toContain("Exército")
  })

  it("nível 1 não promete conta confirmada", () => {
    expect(abrir({}, 1)).not.toContain("Só quem também tem a conta confirmada vê.")
  })
})

describe("tela de editar perfil e foto", () => {
  it("mostra os campos com o valor atual e a foto", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDoPerfil(CONTA), PERFIL)
    cliente.setQueryData(chaveDoAvatar(CONTA), AVATAR)
    const html = renderizar(cliente, createElement(EditarPerfil))
    expect(html).toContain("Editar perfil")
    expect(html).toContain("Ana Souza")
    expect(html).toContain("Mãe de dois")
    expect(html).toContain("https://exemplo.invalid/foto.jpg")
    expect(html).toContain("Salvar alterações")
  })

  it("mostra o bairro gravado, dizendo que é privado, e segue sem ele se a leitura falhar", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDoPerfil(CONTA), PERFIL)
    cliente.setQueryData(chaveDoBairroDoPerfil(CONTA), { bairro: "Flores", cidadeIbge: null })
    const html = renderizar(cliente, createElement(EditarPerfil))
    expect(html).toContain('value="Flores"')
    expect(html).toContain("Só você vê.")

    const falhou = clienteDeTela(1)
    falhou.setQueryData(chaveDoPerfil(CONTA), PERFIL)
    falhar(falhou, chaveDoBairroDoPerfil(CONTA), new FalhaDaApi("indisponivel", 503))
    const semBairro = renderizar(falhou, createElement(EditarPerfil))
    expect(semBairro).toContain("Não foi possível carregar seu bairro.")
    expect(semBairro).toContain("Salvar alterações")
  })

  it("restaura o rascunho da conta sem vazar para outra conta", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDoPerfil(CONTA), PERFIL)
    cliente.setQueryData(chaveDoAvatar(CONTA), { temFoto: false, url: null })
    guardarRascunhoDoPerfil(CONTA, { nome: "Rascunho da Ana", bio: "Texto guardado" })
    const html = renderizar(cliente, createElement(EditarPerfil))
    expect(html).toContain("Rascunho da Ana")
    expect(html).toContain("Texto guardado")
  })

  it("503 ao carregar o perfil mostra erro com tentar de novo", () => {
    const cliente = clienteDeTela(1)
    falhar(cliente, chaveDoPerfil(CONTA), new FalhaDaApi("indisponivel", 503))
    const html = renderizar(cliente, createElement(EditarPerfil))
    expect(html).toContain("Não carregou o seu perfil")
    expect(html).toContain("Tentar de novo")
  })
})

describe("tela de minhas contribuições", () => {
  function semearContribuicoes(cliente: QueryClient) {
    cliente.setQueryData(chaveDasMinhasIndicacoes(CONTA), [
      {
        id: "i1",
        nota: "Chegou no horário",
        bairro: "Flores",
        dia: "2026-12-10",
        mostrarBairro: true,
        notaOcultada: false,
        negocioId: "n1",
        negocio: "Climatiza",
        categoriaNome: "Assistência técnica",
      },
      {
        id: "i2",
        nota: null,
        bairro: "São Lázaro",
        dia: "2026-12-09",
        mostrarBairro: false,
        notaOcultada: false,
        negocioId: "n2",
        negocio: "Costura da Lia",
        categoriaNome: "Beleza",
      },
    ])
    cliente.setQueryData(chaveDasMinhasPerguntas(CONTA), {
      pages: [
        {
          perguntas: [
            {
              id: "q1",
              titulo: "Onde consertar celular?",
              assunto: "Serviços",
              criadaEm: "2026-12-01T12:00:00.000Z",
              autor: "Ana",
              autorId: "u1",
              propria: true,
              resolvida: true,
              respostas: 2,
              grupo: null,
            },
          ],
          proximo: null,
          cidade: "Manaus",
          resolvidas: 1,
        },
      ],
      pageParams: [null],
    })
    cliente.setQueryData(chaveDosMeusDesapegos(CONTA), {
      pages: [
        {
          anuncios: [
            anuncio({ id: "a1", titulo: "Estante ativa" }),
            anuncio({ id: "a2", titulo: "Colchão pausado", status: "paused" }),
            anuncio({ id: "a3", titulo: "TV vendida", status: "sold", precoCents: 40000 }),
            anuncio({
              id: "a4",
              titulo: "Cadeira doada",
              status: "sold",
              precoCents: 0,
              doado: true,
            }),
            anuncio({
              id: "a5",
              titulo: "Apartamento inteiro",
              tipo: "property",
              status: "active",
            }),
          ],
          proximo: null,
          cidade: null,
        },
      ],
      pageParams: [null],
    })
    cliente.setQueryData(chaveDasMinhasSugestoes(CONTA), {
      pages: [
        {
          sugestoes: [
            {
              id: "s1",
              nome: "Padaria Central",
              categoria: "alimentacao",
              bairro: "Centro",
              criadaEm: "2026-12-01T12:00:00.000Z",
              situacao: "recebida",
            },
          ],
          proximo: null,
        },
      ],
      pageParams: [null],
    })
  }

  function abrir(cliente: QueryClient, aba: string): string {
    tela.localizacao = {
      pathname: "/voce",
      search: {},
      searchStr: `?opcao=contribuicoes&aba=${aba}`,
      state: {},
    }
    return renderizar(cliente, createElement(Contribuicoes))
  }

  it("Indicações é a primeira aba, com a nota, o bairro só quando a pessoa mostra e as sugestões", () => {
    const cliente = clienteDeTela(1)
    semearContribuicoes(cliente)
    const html = renderizar(cliente, createElement(Contribuicoes))
    expect(html).toContain("Minhas contribuições")
    expect(html).toContain("Climatiza")
    expect(html).toContain("Chegou no horário")
    expect(html).toContain("Aparece como família de Flores")
    expect(html).toContain("Costura da Lia")
    expect(html).toContain("Seu bairro não aparece")
    expect(html).not.toContain("São Lázaro")
    expect(html).toContain("Editar ou retirar indicação")
    expect(html).toContain("Padaria Central")
    expect(html).toContain("Recebida")
    expect(html).not.toContain("Onde consertar celular?")
  })

  it("Perguntas mostra a situação, as respostas e o que a pessoa pode fazer", () => {
    const cliente = clienteDeTela(1)
    semearContribuicoes(cliente)
    const html = abrir(cliente, "perguntas")
    expect(html).toContain("Onde consertar celular?")
    expect(html).toContain("Resolvida")
    expect(html).toContain("2 respostas")
    for (const acao of ["Reabrir", "Editar", "Excluir"]) expect(html, acao).toContain(acao)
    expect(html).not.toContain("Marcar como resolvida")
    expect(html).not.toContain("Climatiza")
  })

  it("Desapegos mostra cada situação com as ações que o servidor aceita, sem imóvel", () => {
    const cliente = clienteDeTela(1)
    semearContribuicoes(cliente)
    const html = abrir(cliente, "desapegos")
    expect(html).toContain("Estante ativa")
    expect(html).toContain("Disponível")
    expect(html).toContain("Marcar como vendido")
    expect(html).toContain("Pausar")
    expect(html).toContain("Pausado")
    expect(html).toContain("Vendido")
    expect(html).toContain("Doado")
    expect(html).toContain("Reativar")
    expect(html).not.toContain("Apartamento inteiro")
  })

  it.each([
    ["indicacoes", "Nenhuma indicação ainda", "Indicar um negócio"],
    ["perguntas", "Você ainda não perguntou", "Fazer uma pergunta"],
    ["desapegos", "Nenhum desapego ainda", "Anunciar um desapego"],
  ])("a aba %s vazia traz o próximo passo", (aba, titulo, acao) => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDasMinhasIndicacoes(CONTA), [])
    cliente.setQueryData(chaveDasMinhasPerguntas(CONTA), {
      pages: [{ perguntas: [], proximo: null, cidade: "Manaus", resolvidas: 0 }],
      pageParams: [null],
    })
    cliente.setQueryData(chaveDosMeusDesapegos(CONTA), {
      pages: [{ anuncios: [], proximo: null, cidade: null }],
      pageParams: [null],
    })
    cliente.setQueryData(chaveDasMinhasSugestoes(CONTA), {
      pages: [{ sugestoes: [], proximo: null }],
      pageParams: [null],
    })
    const html = abrir(cliente, aba)
    expect(html).toContain(titulo)
    expect(html).toContain(acao)
  })

  it("403 numa aba tira a contagem dela, não apaga as outras e oferece saída real", () => {
    const cliente = clienteDeTela(1)
    semearContribuicoes(cliente)
    falhar(cliente, chaveDasMinhasPerguntas(CONTA), new FalhaDaApi("recusado", 403))
    const negada = abrir(cliente, "perguntas")
    expect(negada).toContain("Não foi possível carregar suas perguntas")
    expect(negada).toContain("Ir para o Início")
    expect(negada).not.toContain("Onde consertar celular?")
    expect(abrir(cliente, "desapegos")).toContain("Estante ativa")
  })
})

describe("tela de salvos", () => {
  it("lista perguntas, desapegos e negócios salvos", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDasPerguntasSalvas(CONTA), [
      {
        id: "q1",
        titulo: "Pergunta salva",
        assunto: "Saúde",
        criadaEm: "2026-12-01T12:00:00.000Z",
        resolvida: false,
      },
    ])
    cliente.setQueryData(chaveDosDesapegosSalvos(CONTA), {
      pages: [
        { anuncios: [anuncio({ id: "a-s", titulo: "Sofá salvo", salvo: true })], proximo: null },
      ],
      pageParams: [null],
    })
    cliente.setQueryData(chaveDosNegociosSalvos(CONTA), {
      pages: [
        {
          negocios: [
            {
              id: "n1",
              nome: "Oficina do Zé",
              categoria: "automotivo",
              categoriaNome: "Automotivo",
              descricao: null,
              reivindicado: false,
              salvo: true,
              indicacoes: 0,
            },
            {
              id: "n2",
              nome: "Não salvo",
              categoria: "outros",
              categoriaNome: "Outros",
              descricao: null,
              reivindicado: false,
              salvo: false,
              indicacoes: 0,
            },
          ],
          categorias: [],
          cidade: "Manaus",
          proximo: null,
        },
      ],
      pageParams: [null],
    })
    const html = renderizar(cliente, createElement(Salvos))
    expect(html).toContain("Salvos")
    expect(html).toContain("Perguntas")
    expect(html).toContain("Pergunta salva")
    expect(html).toContain("Desapegos")
    expect(html).toContain("Sofá salvo")
    expect(html).toContain("Negócios")
    expect(html).toContain("Oficina do Zé")
    expect(html).toContain("Automotivo")
    expect(html).not.toContain("Não salvo")
  })

  it("vazio de salvos oferece o caminho de cada seção", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDasPerguntasSalvas(CONTA), [])
    cliente.setQueryData(chaveDosDesapegosSalvos(CONTA), {
      pages: [{ anuncios: [], proximo: null }],
      pageParams: [null],
    })
    cliente.setQueryData(chaveDosNegociosSalvos(CONTA), {
      pages: [
        {
          negocios: [],
          categorias: [],
          cidade: "Manaus",
          proximo: null,
        },
      ],
      pageParams: [null],
    })
    const html = renderizar(cliente, createElement(Salvos))
    expect(html).toContain("Você ainda não salvou perguntas")
    expect(html).toContain("Ver a Comunidade")
    expect(html).toContain("Você ainda não salvou desapegos")
    expect(html).toContain("Ver desapegos")
    expect(html).toContain("Você ainda não salvou negócios")
    expect(html).toContain("Ver negócios")
  })

  it("falha na página seguinte sem itens mostra erro com tentar de novo, não esqueleto nem vazio", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDasPerguntasSalvas(CONTA), [])
    cliente.setQueryData(chaveDosDesapegosSalvos(CONTA), {
      pages: [{ anuncios: [], proximo: null }],
      pageParams: [null],
    })
    const consulta = cliente
      .getQueryCache()
      .build(cliente, { queryKey: chaveDosNegociosSalvos(CONTA) })
    consulta.setState({
      status: "error",
      error: new FalhaDaApi("indisponivel", 503),
      fetchStatus: "idle",
      data: {
        pages: [{ negocios: [], categorias: [], cidade: "Manaus", proximo: "p2" }],
        pageParams: [null],
      },
      fetchMeta: { fetchMore: { direction: "forward" } },
    })
    const html = renderizar(cliente, createElement(Salvos))
    expect(html).toContain("Não foi possível carregar mais negócios salvos. Tente de novo.")
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("Você ainda não salvou negócios")
  })

  it("falha na próxima página de desapegos sem itens mostra erro com tentar de novo", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDasPerguntasSalvas(CONTA), [])
    cliente.setQueryData(chaveDosNegociosSalvos(CONTA), {
      pages: [{ negocios: [], categorias: [], cidade: "Manaus", proximo: null }],
      pageParams: [null],
    })
    const consulta = cliente
      .getQueryCache()
      .build(cliente, { queryKey: chaveDosDesapegosSalvos(CONTA) })
    consulta.setState({
      status: "error",
      error: new FalhaDaApi("indisponivel", 503),
      fetchStatus: "idle",
      data: {
        pages: [{ anuncios: [], proximo: "p2" }],
        pageParams: [null],
      },
      fetchMeta: { fetchMore: { direction: "forward" } },
    })
    const html = renderizar(cliente, createElement(Salvos))
    expect(html).toContain("Não foi possível carregar mais desapegos salvos. Tente de novo.")
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("Você ainda não salvou desapegos")
  })

  it("não diz que nada foi salvo enquanto ainda há páginas para ler", () => {
    const cliente = clienteDeTela(1)
    cliente.setQueryData(chaveDasPerguntasSalvas(CONTA), [])
    cliente.setQueryData(chaveDosDesapegosSalvos(CONTA), {
      pages: [{ anuncios: [], proximo: "proxima" }],
      pageParams: [null],
    })
    cliente.setQueryData(chaveDosNegociosSalvos(CONTA), {
      pages: [{ negocios: [], categorias: [], cidade: "Manaus", proximo: "proxima" }],
      pageParams: [null],
    })
    const html = renderizar(cliente, createElement(Salvos))
    expect(html).not.toContain("Você ainda não salvou desapegos")
    expect(html).not.toContain("Você ainda não salvou negócios")
  })
})
