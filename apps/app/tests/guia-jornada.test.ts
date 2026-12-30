import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { EntradaDoGuia, GuiaDaCidade, VerbeteDoGuia } from "@/lib/dados/guia"
import { CATEGORIAS_DO_GUIA } from "@/lib/dados/guia"
import { caminhoComParametros, rotaPeloCaminho, rotaPorNome } from "@/lib/navegacao/rotas"
import { caminhoDoAviso, TELAS_DE_DESTINO } from "@/src/avisos/destino"
import { acoesDeCriar } from "@/src/criar/acoes"
import { ProvedorDeAvisos } from "@/src/ds"
import { progressoInicial } from "@/src/entrada/estrutura/fluxo"
import {
  CATEGORIAS_DO_GUIA_EM_ORDEM,
  iconeDaCategoriaDoGuia,
  rotuloDaCategoriaDoGuia,
} from "@/src/guia/categorias"
import {
  chaveDaLista,
  chaveDasCorrecoes,
  chaveDosSalvos,
  chaveDoVerbete,
  cidadeMudouEntrePaginas,
  juntarGuia,
} from "@/src/guia/consulta"
import { invalidarAposEnvioNoGuia, tentarEnviarNoGuia } from "@/src/guia/envio"
import {
  descricaoDaFalha,
  estadoDaFalha,
  mensagemDaFalha,
  servicoIndisponivel,
} from "@/src/guia/falha"
import { podeAbrirAtualizacao, podeRemoverDosSalvos, telaDoVerbete } from "@/src/guia/ficha"
import {
  buscaDoRoteador,
  FILTROS_DO_GUIA_VAZIOS,
  lerFiltrosDaLocalizacao,
  temFiltroAtivo,
  urlDoGuia,
} from "@/src/guia/filtros"
import {
  buscaComFormulario,
  formularioAberto,
  PARAMETRO_DA_ATUALIZACAO,
  PARAMETRO_DO_LUGAR,
} from "@/src/guia/navegacao"
import {
  chaveDaAtualizacao,
  guardarRascunhoDaAtualizacao,
  guardarRascunhoDoLugar,
  lerRascunhoDaAtualizacao,
  lerRascunhoDoLugar,
  limparRascunhoDaAtualizacao,
  limparRascunhoDoLugar,
  limparRascunhosDoGuia,
} from "@/src/guia/rascunho"
import { alternarSalvo } from "@/src/guia/useSalvar"
import {
  CAMPOS_DA_ATUALIZACAO_VAZIOS,
  CAMPOS_DO_LUGAR_VAZIOS,
  dadosDaAtualizacao,
  dadosDoLugar,
  errosDaAtualizacao,
  errosDoLugar,
  LIMITES_DO_GUIA,
  siteSeguro,
  telefoneLigavel,
} from "@/src/guia/validacao"
import { abaDoCaminho, temColunasProprias } from "@/src/navegacao/abas"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { caminhoDeEntrada, decidirAcesso, rotaDaGuarda } from "@/src/sessao/guarda"
import type { Sessao } from "@/src/sessao/sessao"
import { BLOCOS_COM_TELA } from "@/src/telas/explorar/blocos-sem-tela"
import { ListaDeGuia } from "@/src/telas/guia/ListaDeGuia"
import { Verbete } from "@/src/telas/guia/Verbete"
import { GuiaSalvos } from "@/src/telas/voce/Salvos"
import { OPCOES_DE_VOCE } from "@/src/voce/opcoes"

const ID = "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60"
const CONTA = "a".repeat(32)
const OUTRA = "b".repeat(32)

const tela = vi.hoisted(() => ({
  localizacao: {
    pathname: "/guia",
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
  useRouter: () => ({
    history: { back: tela.voltar, canGoBack: () => true },
    navigate: tela.navegar,
  }),
  useParams: () => tela.parametros,
}))

function entrada(partes: Partial<EntradaDoGuia> = {}): EntradaDoGuia {
  return {
    id: ID,
    categoria: "school",
    nome: "Escola Modelo",
    descricao: "Turno integral.",
    site: "https://escola.exemplo",
    telefone: "(92) 3232-1010",
    salvo: false,
    ...partes,
  }
}

function verbete(partes: Partial<VerbeteDoGuia> = {}): VerbeteDoGuia {
  return {
    entrada: entrada(),
    podeSalvar: true,
    podeSugerir: true,
    ...partes,
  }
}

function pagina(partes: Partial<GuiaDaCidade> = {}): GuiaDaCidade {
  return { entradas: [], cidade: "Cidade Nova", proximo: null, ...partes }
}

function clienteDeTela(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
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

function comErro(cliente: QueryClient, chave: readonly unknown[], erro: unknown): void {
  const consulta = cliente.getQueryCache().build(cliente, { queryKey: chave })
  consulta.setState({ status: "error", error: erro as Error, fetchStatus: "idle", data: undefined })
}

beforeEach(() => {
  fixarEscopoDaConta(CONTA)
  limparRascunhosDoGuia()
  tela.localizacao = { pathname: "/guia", search: {}, searchStr: "", state: {} }
  tela.parametros = { id: ID }
  tela.navegar.mockClear()
  tela.voltar.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("categorias do Guia em português", () => {
  it("as quatro categorias do contrato têm rótulo e ícone (positivo)", () => {
    expect(rotuloDaCategoriaDoGuia("school")).toBe("Colégio")
    expect(rotuloDaCategoriaDoGuia("hospital")).toBe("Hospital")
    expect(rotuloDaCategoriaDoGuia("transporter")).toBe("Transportadora")
    expect(rotuloDaCategoriaDoGuia("courier")).toBe("Despachante")
    for (const categoria of CATEGORIAS_DO_GUIA) {
      expect(rotuloDaCategoriaDoGuia(categoria)).not.toBe(categoria)
      expect(iconeDaCategoriaDoGuia(categoria)).toBeTruthy()
    }
    expect(CATEGORIAS_DO_GUIA_EM_ORDEM).toEqual([...CATEGORIAS_DO_GUIA])
  })
})

describe("filtros do Guia no endereço", () => {
  it("lê q e categoria válidos; valor torto não vira filtro (positivo e negativo)", () => {
    expect(lerFiltrosDaLocalizacao({ search: { q: " escola ", categoria: "school" } })).toEqual({
      termo: "escola",
      categoria: "school",
    })
    expect(lerFiltrosDaLocalizacao({ search: { q: "x", categoria: "banco" } })).toEqual({
      termo: "x",
      categoria: null,
    })
    expect(lerFiltrosDaLocalizacao({ searchStr: "?q=hospital&categoria=hospital" })).toEqual({
      termo: "hospital",
      categoria: "hospital",
    })
    expect(lerFiltrosDaLocalizacao({})).toEqual(FILTROS_DO_GUIA_VAZIOS)
  })

  it("só filtro ativo entra no search do roteador; termo acima do teto não quebra o pedido", () => {
    expect(buscaDoRoteador(FILTROS_DO_GUIA_VAZIOS)).toEqual({})
    expect(buscaDoRoteador({ termo: "  abc ", categoria: null })).toEqual({ q: "abc" })
    expect(buscaDoRoteador({ termo: "", categoria: "courier" })).toEqual({ categoria: "courier" })
    expect(buscaDoRoteador({ termo: "a".repeat(81), categoria: null })).toEqual({})
    expect(urlDoGuia(FILTROS_DO_GUIA_VAZIOS)).toBe("/guia")
    expect(urlDoGuia({ termo: "escola", categoria: "school" })).toBe(
      "/guia?q=escola&categoria=school",
    )
    expect(temFiltroAtivo(FILTROS_DO_GUIA_VAZIOS)).toBe(false)
    expect(temFiltroAtivo({ termo: " ", categoria: null })).toBe(false)
    expect(temFiltroAtivo({ termo: "", categoria: "school" })).toBe(true)
  })

  it("o formulário aberto mora no endereço e some ao fechar", () => {
    expect(formularioAberto("?sugerir=1", PARAMETRO_DO_LUGAR)).toBe(true)
    expect(formularioAberto("?sugerir=true", PARAMETRO_DO_LUGAR)).toBe(true)
    expect(formularioAberto({ sugerir: true }, PARAMETRO_DO_LUGAR)).toBe(true)
    expect(formularioAberto({ sugerir: "1" }, PARAMETRO_DO_LUGAR)).toBe(true)
    expect(formularioAberto("", PARAMETRO_DO_LUGAR)).toBe(false)
    expect(formularioAberto("?sugestao=1", PARAMETRO_DA_ATUALIZACAO)).toBe(true)
    expect(
      formularioAberto(`?sugestao=${encodeURIComponent('"1"')}`, PARAMETRO_DA_ATUALIZACAO),
    ).toBe(true)
    expect(buscaComFormulario({ q: "x" }, PARAMETRO_DO_LUGAR, true)).toEqual({
      q: "x",
      sugerir: "1",
    })
    expect(buscaComFormulario({ q: "x", sugerir: "1" }, PARAMETRO_DO_LUGAR, false)).toEqual({
      q: "x",
    })
  })
})

describe("validação dos formulários do Guia", () => {
  it("campos válidos passam e viram o corpo da sugestão (positivo)", () => {
    const campos = {
      nome: "  Escola Modelo  ",
      categoria: "school" as const,
      descricao: "  Turno integral. ",
      site: " https://escola.exemplo ",
      telefone: " (92) 3232-1010 ",
    }
    expect(errosDoLugar(campos)).toEqual({})
    expect(dadosDoLugar(campos)).toEqual({
      nome: "Escola Modelo",
      categoria: "school",
      descricao: "Turno integral.",
      site: "https://escola.exemplo",
      telefone: "(92) 3232-1010",
    })
  })

  it("o lugar sem opcionais manda só o essencial; campo vazio não viaja", () => {
    const campos = { ...CAMPOS_DO_LUGAR_VAZIOS, nome: "Posto", categoria: "hospital" as const }
    expect(errosDoLugar(campos)).toEqual({})
    expect(dadosDoLugar(campos)).toEqual({ nome: "Posto", categoria: "hospital", descricao: "" })
  })

  it("cada erro do lugar aparece no campo certo (negativo)", () => {
    const erros = errosDoLugar({
      nome: "x",
      categoria: "",
      descricao: "a".repeat(LIMITES_DO_GUIA.descricaoDoLugar + 1),
      site: "javascript:alert(1)",
      telefone: "123",
    })
    expect(erros.nome).toContain("2 a 120")
    expect(erros.categoria).toBe("Escolha uma categoria.")
    expect(erros.descricao).toContain("500")
    expect(erros.site).toContain("http:// ou https://")
    expect(erros.telefone).toContain("telefone")
    expect(
      errosDoLugar({ ...CAMPOS_DO_LUGAR_VAZIOS, nome: "a".repeat(121), categoria: "school" }).nome,
    ).toContain("2 a 120")
    expect(
      errosDoLugar({ ...CAMPOS_DO_LUGAR_VAZIOS, nome: "Ok", categoria: "school", site: "ftp://x" })
        .site,
    ).toContain("http:// ou https://")
  })

  it("atualização: descrição obrigatória e limites; corpo aparado (positivo e negativo)", () => {
    expect(errosDaAtualizacao(CAMPOS_DA_ATUALIZACAO_VAZIOS).descricao).toBe(
      "Descreva o que precisa mudar nesta referência.",
    )
    expect(
      errosDaAtualizacao({ descricao: "  o telefone mudou  ", referencia: " liguei " }),
    ).toEqual({})
    expect(
      dadosDaAtualizacao({ descricao: "  o telefone mudou  ", referencia: " liguei " }),
    ).toEqual({
      descricao: "o telefone mudou",
      referencia: "liguei",
    })
    const longa = errosDaAtualizacao({
      descricao: "a".repeat(LIMITES_DO_GUIA.descricaoDaAtualizacao + 1),
      referencia: "r".repeat(LIMITES_DO_GUIA.referencia + 1),
    })
    expect(longa.descricao).toContain("2000")
    expect(longa.referencia).toContain("500")
  })

  it("site só abre em http/https; telefone só vira ligação quando parece telefone", () => {
    expect(siteSeguro("https://escola.exemplo/path")).toBe("https://escola.exemplo/path")
    expect(siteSeguro("http://escola.exemplo")).toBe("http://escola.exemplo")
    expect(siteSeguro("javascript:alert(1)")).toBeNull()
    expect(siteSeguro("data:text/html,oi")).toBeNull()
    expect(siteSeguro("ftp://exemplo.invalid")).toBeNull()
    expect(siteSeguro("")).toBeNull()
    expect(siteSeguro(null)).toBeNull()
    expect(telefoneLigavel("(92) 3232-1010")).toBe("tel:9232321010")
    expect(telefoneLigavel("+55 (92) 99999-0000")).toBe("tel:+5592999990000")
    expect(telefoneLigavel("123")).toBeNull()
    expect(telefoneLigavel("nao é telefone")).toBeNull()
  })
})

describe("envio dos formulários: toque duplo e falha", () => {
  it("o segundo envio enquanto o primeiro está em curso é ignorado", async () => {
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(CONTA, "guia", "teste-dobro"))
    let liberar: (() => void) | undefined
    const executar = vi.fn(async () => {
      await new Promise<void>((resolve) => {
        liberar = resolve
      })
    })
    const primeira = tentarEnviarNoGuia({ guarda, acao: "lugar", executar })
    const segunda = await tentarEnviarNoGuia({ guarda, acao: "lugar", executar })
    expect(segunda).toEqual({ tipo: "ignorado" })
    liberar?.()
    await expect(primeira).resolves.toEqual({ tipo: "enviado" })
    expect(executar).toHaveBeenCalledTimes(1)
  })

  it("falha de rede devolve a mensagem e libera a próxima tentativa (o texto fica com quem chamou)", async () => {
    const guarda = criarGuardaDeEnvio()
    const executar = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new FalhaDaApi("rede", 0))
      .mockResolvedValueOnce(undefined)
    await expect(tentarEnviarNoGuia({ guarda, acao: "atualizar", executar })).resolves.toEqual({
      tipo: "falha",
      mensagem: "Sem conexão. Confira a internet e tente de novo.",
    })
    expect(guarda.ocupado()).toBe(false)
    await expect(tentarEnviarNoGuia({ guarda, acao: "atualizar", executar })).resolves.toEqual({
      tipo: "enviado",
    })
    expect(executar).toHaveBeenCalledTimes(2)
  })

  it("a frase do servidor vale para limite, recusa e falta de artigo", () => {
    expect(
      mensagemDaFalha(
        new FalhaDaApi("limite", 429, "limite", "Você já tem cinco sugestões aguardando revisão."),
        "lugar",
      ),
    ).toBe("Você já tem cinco sugestões aguardando revisão.")
    expect(
      mensagemDaFalha(
        new FalhaDaApi("recusado", 403, "localidade", "Só membros de uma cidade podem sugerir."),
        "lugar",
      ),
    ).toContain("Só membros")
    expect(mensagemDaFalha(new FalhaDaApi("invalido", 400, "sem-artigo"), "atualizar")).toContain(
      "ainda não tem ficha publicada",
    )
    expect(mensagemDaFalha(new FalhaDaApi("indisponivel", 503), "lista")).toContain(
      "serviço está indisponível",
    )
    expect(mensagemDaFalha(new FalhaDaApi("nao-encontrado", 404), "verbete")).toContain(
      "não está mais disponível",
    )
  })

  it("em todo sucesso invalida Minhas sugestões; lugar novo invalida a lista; falha não invalida (positivo e negativo)", async () => {
    const cliente = new QueryClient()
    const espiar = vi.spyOn(cliente, "invalidateQueries")
    invalidarAposEnvioNoGuia(cliente, CONTA, "atualizacao", ID)
    expect(espiar).toHaveBeenCalledWith({ queryKey: chaveDasCorrecoes(CONTA, ID) })
    expect(espiar).toHaveBeenCalledWith({ queryKey: chaveDoVerbete(CONTA, ID) })
    espiar.mockClear()
    invalidarAposEnvioNoGuia(cliente, CONTA, "lugar")
    expect(espiar).toHaveBeenCalledWith({ queryKey: ["guia", CONTA, "lista"] })
    expect(espiar).not.toHaveBeenCalledWith({ queryKey: chaveDasCorrecoes(CONTA, ID) })
    espiar.mockClear()
    const guarda = criarGuardaDeEnvio()
    const resultado = await tentarEnviarNoGuia({
      guarda,
      acao: "atualizar",
      executar: async () => {
        throw new FalhaDaApi("indisponivel", 503)
      },
    })
    expect(resultado.tipo).toBe("falha")
    expect(espiar).not.toHaveBeenCalled()
  })
})

describe("rascunho em memória por conta", () => {
  it("guarda, lê e limpa separado por conta e por verbete (positivo e negativo)", () => {
    const doLugar = { ...CAMPOS_DO_LUGAR_VAZIOS, nome: "Escola" }
    guardarRascunhoDoLugar(CONTA, doLugar)
    expect(lerRascunhoDoLugar(CONTA)).toEqual(doLugar)
    expect(lerRascunhoDoLugar(OUTRA)).toEqual(CAMPOS_DO_LUGAR_VAZIOS)
    limparRascunhoDoLugar(CONTA)
    expect(lerRascunhoDoLugar(CONTA)).toEqual(CAMPOS_DO_LUGAR_VAZIOS)

    const daAtualizacao = { descricao: "Mudou o telefone", referencia: "Liguei" }
    guardarRascunhoDaAtualizacao(CONTA, ID, daAtualizacao)
    expect(lerRascunhoDaAtualizacao(CONTA, ID)).toEqual(daAtualizacao)
    expect(lerRascunhoDaAtualizacao(CONTA, "outro")).toEqual(CAMPOS_DA_ATUALIZACAO_VAZIOS)
    expect(lerRascunhoDaAtualizacao(OUTRA, ID)).toEqual(CAMPOS_DA_ATUALIZACAO_VAZIOS)
    limparRascunhoDaAtualizacao(CONTA, ID)
    expect(lerRascunhoDaAtualizacao(CONTA, ID)).toEqual(CAMPOS_DA_ATUALIZACAO_VAZIOS)
  })

  it("A e B guardam rascunhos separados: trocar de referência não vaza o texto (positivo e negativo)", () => {
    const OUTRO_ID = "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f61"
    const deA = { descricao: "Texto de A", referencia: "" }
    const deB = { descricao: "Texto de B", referencia: "Site de B" }
    expect(chaveDaAtualizacao(CONTA, ID)).not.toBe(chaveDaAtualizacao(CONTA, OUTRO_ID))
    expect(chaveDaAtualizacao(CONTA, ID)).not.toBe(chaveDaAtualizacao(OUTRA, ID))
    guardarRascunhoDaAtualizacao(CONTA, ID, deA)
    guardarRascunhoDaAtualizacao(CONTA, OUTRO_ID, deB)
    expect(lerRascunhoDaAtualizacao(CONTA, ID)).toEqual(deA)
    expect(lerRascunhoDaAtualizacao(CONTA, OUTRO_ID)).toEqual(deB)
    expect(lerRascunhoDaAtualizacao(OUTRA, ID)).toEqual(CAMPOS_DA_ATUALIZACAO_VAZIOS)
    limparRascunhoDaAtualizacao(CONTA, ID)
    expect(lerRascunhoDaAtualizacao(CONTA, ID)).toEqual(CAMPOS_DA_ATUALIZACAO_VAZIOS)
    expect(lerRascunhoDaAtualizacao(CONTA, OUTRO_ID)).toEqual(deB)
  })
})

describe("guarda, rotas, abas e entradas do Guia", () => {
  it("visitante não vê o Guia (convite) e conta abre (positivo e negativo)", () => {
    const visitante: Sessao = { estado: "visitante" }
    const conta: Sessao = { estado: "conta", escopo: CONTA, nivel: 1 }
    expect(rotaDaGuarda("/guia")).toBe("negocios")
    expect(rotaDaGuarda(`/guia/${ID}`)).toBe("negocios")
    expect(decidirAcesso(rotaDaGuarda("/guia"), visitante)).toEqual({ tipo: "convite" })
    expect(decidirAcesso(rotaDaGuarda(`/guia/${ID}`), visitante)).toEqual({ tipo: "convite" })
    expect(decidirAcesso(rotaDaGuarda("/guia"), conta)).toEqual({ tipo: "mostrar" })
  })

  it("conta sem cidade atual não chega ao Guia: a guarda leva ao passo de cidade da entrada", () => {
    const semCidade: Sessao = {
      estado: "entrada",
      escopo: CONTA,
      passo: "cidade",
      nivel: 0,
      progresso: { ...progressoInicial(), etapa: "cidade", autenticado: true },
    }
    expect(decidirAcesso(rotaDaGuarda("/guia"), semCidade)).toEqual({
      tipo: "ir-para-entrada",
      estado: "cidade",
    })
    expect(decidirAcesso(rotaDaGuarda(`/guia/${ID}`), semCidade)).toEqual({
      tipo: "ir-para-entrada",
      estado: "cidade",
    })
    expect(caminhoDeEntrada("/guia", "", "cidade")).toBe("/entrar/cidade?redirect=%2Fapp%2Fguia")
  })

  it("o catálogo e o roteador têm lista e verbete, com duas colunas no computador", () => {
    expect(rotaPorNome("guia")).toMatchObject({ caminho: "/guia" })
    expect(rotaPorNome("verbete")).toMatchObject({ caminho: "/guia/$id" })
    expect(caminhoComParametros("verbete", { id: ID })).toBe(`/guia/${ID}`)
    expect(rotaPeloCaminho(`/guia/${ID}`)?.nome).toBe("verbete")
    expect(temColunasProprias("/guia")).toBe(true)
    expect(temColunasProprias(`/guia/${ID}`)).toBe(true)
    expect(temColunasProprias("/guia/")).toBe(false)
    expect(temColunasProprias("/guia/a/b")).toBe(false)
    expect(abaDoCaminho("/guia")).toBe("inicio")
  })

  it("Você tem a opção do Guia, o Criar não muda e a flag dos blocos liga só o guia", () => {
    expect(OPCOES_DE_VOCE.find((item) => item.id === "guia")).toMatchObject({
      href: "/guia",
      titulo: "Guia da cidade",
      icone: "menu_book",
    })
    expect(acoesDeCriar(false).map((acao) => acao.nome)).not.toContain("guia")
    expect(BLOCOS_COM_TELA.guia).toBe(true)
    expect(BLOCOS_COM_TELA.evento).toBe(false)
    expect(BLOCOS_COM_TELA.grupo).toBe(false)
  })

  it("o aviso do guia só vira link quando traz o id do verbete", () => {
    expect(caminhoDoAviso(`/app/guia/${ID}`)).toEqual({
      nome: "verbete",
      caminho: `/guia/${ID}`,
    })
    expect(TELAS_DE_DESTINO.has("verbete")).toBe(true)
    expect(caminhoDoAviso("/app/guia")).toBeNull()
    expect(caminhoDoAviso("/app/guia/")).toBeNull()
  })
})

describe("junção das páginas e estado do verbete", () => {
  it("junta páginas do Guia sem repetir referência e para se a cidade muda", () => {
    const p1: GuiaDaCidade = { entradas: [entrada()], cidade: "Manaus", proximo: "c1" }
    const p2: GuiaDaCidade = {
      entradas: [entrada({ id: "outro" }), entrada()],
      cidade: "Manaus",
      proximo: null,
    }
    expect(juntarGuia([p1, p2])).toEqual({
      entradas: [entrada(), entrada({ id: "outro" })],
      cidade: "Manaus",
      proximo: null,
    })
    expect(juntarGuia([p1, { ...p2, cidade: "Outra" }])?.entradas).toEqual([entrada()])
  })

  it("página de outra cidade acusa troca de cidade para a lista recomeçar; mesma cidade não (positivo e negativo)", () => {
    const p1: GuiaDaCidade = { entradas: [entrada()], cidade: "Manaus", proximo: "c1" }
    const mesma: GuiaDaCidade = { ...p1, proximo: null }
    const outra: GuiaDaCidade = { ...p1, cidade: "Belém", proximo: null }
    expect(cidadeMudouEntrePaginas([p1, mesma])).toBe(false)
    expect(cidadeMudouEntrePaginas([p1])).toBe(false)
    expect(cidadeMudouEntrePaginas([])).toBe(false)
    expect(cidadeMudouEntrePaginas([p1, outra])).toBe(true)
  })

  it("?sugestao=1 só abre com podeSugerir; remover dos salvos só em outra cidade salva", () => {
    expect(podeAbrirAtualizacao(true, true)).toBe(true)
    expect(podeAbrirAtualizacao(true, false)).toBe(false)
    expect(podeAbrirAtualizacao(false, true)).toBe(false)
    expect(
      podeRemoverDosSalvos(verbete({ podeSalvar: false, entrada: entrada({ salvo: true }) })),
    ).toBe(true)
    expect(podeRemoverDosSalvos(verbete({ podeSalvar: false }))).toBe(false)
    expect(
      podeRemoverDosSalvos(verbete({ podeSalvar: true, entrada: entrada({ salvo: true }) })),
    ).toBe(false)
  })

  it("id inválido e 404 viram estado próprio; cacheização só avisa em falha comum", () => {
    expect(
      telaDoVerbete({
        idValido: false,
        data: undefined,
        isError: false,
        error: null,
        fetchStatus: "idle",
      }),
    ).toEqual({ tipo: "id-invalido" })
    expect(
      telaDoVerbete({
        idValido: true,
        data: undefined,
        isError: true,
        error: new FalhaDaApi("nao-encontrado", 404),
        fetchStatus: "idle",
      }),
    ).toEqual({ tipo: "indisponivel" })
    expect(
      telaDoVerbete({
        idValido: true,
        data: undefined,
        isError: false,
        error: null,
        fetchStatus: "paused",
      }),
    ).toEqual({ tipo: "sem-conexao" })
    expect(
      telaDoVerbete({
        idValido: true,
        data: undefined,
        isError: false,
        error: null,
        fetchStatus: "fetching",
      }),
    ).toEqual({ tipo: "carregando" })
    const dado = verbete()
    expect(
      telaDoVerbete({
        idValido: true,
        data: dado,
        isError: true,
        error: new FalhaDaApi("rede", 0),
        fetchStatus: "idle",
      }),
    ).toMatchObject({ tipo: "verbete", verbete: dado, aviso: expect.any(Object) })
    expect(estadoDaFalha(new FalhaDaApi("recusado", 403))).toBe("sem-permissao")
    expect(servicoIndisponivel(new FalhaDaApi("indisponivel", 503))).toBe(true)
    expect(descricaoDaFalha(new FalhaDaApi("indisponivel", 503))).toContain("indisponível")
  })
})

describe("salvar no Guia: otimista, reversão e conta", () => {
  function clienteComGuia(): QueryClient {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDaLista(CONTA, "", null), {
      pages: [pagina({ entradas: [entrada()] })],
      pageParams: [null],
    })
    cliente.setQueryData(chaveDoVerbete(CONTA, ID), verbete())
    cliente.setQueryData(chaveDosSalvos(CONTA), [entrada({ salvo: true })])
    return cliente
  }

  it("salva otimista na lista e no verbete e avisa com Desfazer (positivo)", async () => {
    const cliente = clienteComGuia()
    const fetch = vi.fn(async () => new Response(JSON.stringify({ salvo: true }), { status: 200 }))
    vi.stubGlobal("fetch", fetch)
    const avisar = vi.fn()
    const resultado = await alternarSalvo({
      cliente,
      escopo: CONTA,
      id: ID,
      salvoAtual: false,
      avisar,
    })
    expect(resultado).toEqual({ tipo: "sucesso" })
    expect(
      cliente.getQueryData<{ pages: GuiaDaCidade[] }>(chaveDaLista(CONTA, "", null))?.pages[0]
        ?.entradas[0]?.salvo,
    ).toBe(true)
    expect(cliente.getQueryData<VerbeteDoGuia>(chaveDoVerbete(CONTA, ID))?.entrada.salvo).toBe(true)
    expect(fetch).toHaveBeenCalledWith(
      `/api/app/guia/${ID}/salvo`,
      expect.objectContaining({ method: "PUT" }),
    )
    expect(avisar).toHaveBeenCalledWith(expect.objectContaining({ texto: "Referência salva" }))
    expect(typeof avisar.mock.calls[0]?.[0]?.desfazer).toBe("function")
  })

  it("recusa reverte o marcador e avisa com o erro; conta trocada não altera cache nem avisa", async () => {
    const cliente = clienteComGuia()
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            erro: "recusado",
            mensagem: "Esta referência não pode ser salva pela sua conta.",
          }),
          { status: 403 },
        ),
    )
    vi.stubGlobal("fetch", fetch)
    const avisar = vi.fn()
    const resultado = await alternarSalvo({
      cliente,
      escopo: CONTA,
      id: ID,
      salvoAtual: false,
      avisar,
    })
    expect(resultado).toEqual({
      tipo: "recusa",
      mensagem: "Esta referência não pode ser salva pela sua conta.",
    })
    expect(
      cliente.getQueryData<{ pages: GuiaDaCidade[] }>(chaveDaLista(CONTA, "", null))?.pages[0]
        ?.entradas[0]?.salvo,
    ).toBe(false)
    expect(avisar).toHaveBeenCalledWith({
      texto: "Esta referência não pode ser salva pela sua conta.",
      tipo: "erro",
    })

    const clienteOutra = clienteComGuia()
    const fetchOk = vi.fn(
      async () => new Response(JSON.stringify({ salvo: true }), { status: 200 }),
    )
    vi.stubGlobal("fetch", fetchOk)
    const avisarOutra = vi.fn()
    fixarEscopoDaConta(OUTRA)
    await alternarSalvo({
      cliente: clienteOutra,
      escopo: CONTA,
      id: ID,
      salvoAtual: false,
      avisar: avisarOutra,
    })
    expect(
      clienteOutra.getQueryData<{ pages: GuiaDaCidade[] }>(chaveDaLista(CONTA, "", null))?.pages[0]
        ?.entradas[0]?.salvo,
    ).toBe(false)
    expect(avisarOutra).not.toHaveBeenCalled()
  })
})

describe("tela da lista do Guia", () => {
  function clienteLista(
    paginas: readonly GuiaDaCidade[],
    termo = "",
    categoria: string | null = null,
  ): QueryClient {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDaLista(CONTA, termo, categoria), {
      pages: [...paginas],
      pageParams: paginas.map(() => null),
    })
    return cliente
  }

  it("mostra título, busca, chips em português, itens e Ver mais (positivo)", () => {
    const cliente = clienteLista([
      pagina({
        entradas: [
          entrada({ id: "e1", nome: "Escola Modelo", categoria: "school" }),
          entrada({ id: "e2", nome: "Hospital Bom", categoria: "hospital" }),
        ],
        proximo: "c2",
      }),
    ])
    const html = renderizar(cliente, createElement(ListaDeGuia))
    expect(html).toContain("Guia da cidade")
    expect(html).toContain("Referências úteis de Cidade Nova")
    expect(html).toContain("Sugerir um lugar")
    for (const rotulo of ["Todas", "Colégio", "Hospital", "Transportadora", "Despachante"]) {
      expect(html).toContain(rotulo)
    }
    expect(html).toContain("Escola Modelo")
    expect(html).toContain("Hospital Bom")
    expect(html).toContain("Ver mais")
  })

  it("sem cidade atual não oferece Sugerir um lugar (positivo e negativo)", () => {
    const comCidade = renderizar(
      clienteLista([pagina({ cidade: "Cidade Nova" })]),
      createElement(ListaDeGuia),
    )
    expect(comCidade).toContain("Sugerir um lugar")
    const semCidade = renderizar(clienteLista([pagina({ cidade: "" })]), createElement(ListaDeGuia))
    expect(semCidade).not.toContain("Sugerir um lugar")
    expect(semCidade).not.toContain("Sugira um lugar")
  })

  it("vazio com filtro oferece limpar e perguntar aos vizinhos; sem filtro oferece sugerir lugar", () => {
    tela.localizacao = {
      pathname: "/guia",
      search: { q: "escola" },
      searchStr: "?q=escola",
      state: {},
    }
    const comFiltro = renderizar(clienteLista([pagina()], "escola"), createElement(ListaDeGuia))
    expect(comFiltro).toContain("Nada encontrado no Guia")
    expect(comFiltro).toContain("Limpar filtro")
    expect(comFiltro).toContain("Perguntar aos vizinhos")
    expect(comFiltro).not.toContain("Nenhuma referência ainda")

    tela.localizacao = { pathname: "/guia", search: {}, searchStr: "", state: {} }
    const semFiltro = renderizar(clienteLista([pagina()]), createElement(ListaDeGuia))
    expect(semFiltro).toContain("Nenhuma referência ainda")
    expect(semFiltro).toContain("Sugerir um lugar")
  })

  it("falha de leitura nunca aparece como vazio; 503 e sem permissão têm estado próprio", () => {
    const cliente503 = clienteDeTela()
    comErro(cliente503, chaveDaLista(CONTA, "", null), new FalhaDaApi("indisponivel", 503))
    const html503 = renderizar(cliente503, createElement(ListaDeGuia))
    expect(html503).toContain("Serviço indisponível")
    expect(html503).toContain("Tentar de novo")
    expect(html503).not.toContain("Nenhuma referência ainda")

    const cliente403 = clienteLista([pagina({ entradas: [entrada()] })])
    comErro(cliente403, chaveDaLista(CONTA, "", null), new FalhaDaApi("recusado", 403))
    const html403 = renderizar(cliente403, createElement(ListaDeGuia))
    expect(html403).toContain("Não foi possível abrir o Guia")
    expect(html403).not.toContain("Escola Modelo")
  })
})

describe("tela do verbete do Guia", () => {
  function clienteVerbete(dados: VerbeteDoGuia): QueryClient {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDoVerbete(CONTA, ID), dados)
    return cliente
  }

  it("mostra nome, categoria, texto, contato com ligação e site seguro, salvar e sugerir atualização", () => {
    const html = renderizar(clienteVerbete(verbete()), createElement(Verbete))
    expect(html).toContain("Escola Modelo")
    expect(html).toContain("Colégio")
    expect(html).toContain("Turno integral.")
    expect(html).toContain("Ligar")
    expect(html).toContain("Abrir site")
    expect(html).toContain("https://escola.exemplo")
    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).toContain('aria-label="Salvar"')
    expect(html).toContain("Sugerir atualização")
    expect(html).not.toContain("Minhas sugestões")
  })

  it("site fora de http/https não vira link e podeSugerir falso esconde a sugestão (negativo)", () => {
    const html = renderizar(
      clienteVerbete(
        verbete({
          entrada: entrada({ site: "javascript:alert(1)" }),
          podeSugerir: false,
        }),
      ),
      createElement(Verbete),
    )
    expect(html).not.toContain("Abrir site")
    expect(html).not.toContain("javascript:alert")
    expect(html).not.toContain("Sugerir atualização")
    expect(html).toContain("Ligar")
  })

  it("referência de outra cidade e inexistente têm estado próprio com volta ao Guia", () => {
    const outraCidade = renderizar(
      clienteVerbete(verbete({ podeSalvar: false })),
      createElement(Verbete),
    )
    expect(outraCidade).toContain("Referência de outra cidade")
    expect(outraCidade).toContain("Voltar ao Guia")
    expect(outraCidade).not.toContain("Escola Modelo")
    expect(outraCidade).not.toContain("Remover dos salvos")

    const outraCidadeSalva = renderizar(
      clienteVerbete(verbete({ podeSalvar: false, entrada: entrada({ salvo: true }) })),
      createElement(Verbete),
    )
    expect(outraCidadeSalva).toContain("Referência de outra cidade")
    expect(outraCidadeSalva).toContain("Remover dos salvos")

    const inexistente = clienteDeTela()
    comErro(inexistente, chaveDoVerbete(CONTA, ID), new FalhaDaApi("nao-encontrado", 404))
    const htmlInexistente = renderizar(inexistente, createElement(Verbete))
    expect(htmlInexistente).toContain("Referência não encontrada")
    expect(htmlInexistente).toContain("Voltar ao Guia")

    tela.parametros = { id: "nao-e-uuid" }
    const invalido = renderizar(clienteDeTela(), createElement(Verbete))
    expect(invalido).toContain("Referência não encontrada")
  })

  it("Minhas sugestões só aparece quando há sugestão e mostra estado e decisão", () => {
    const cliente = clienteVerbete(verbete())
    cliente.setQueryData(chaveDasCorrecoes(CONTA, ID), [
      {
        id: "s1",
        status: "Recebida",
        descricao: "O telefone mudou.",
        decisao: null,
        criadaEm: "2026-12-23T10:00:00.000Z",
      },
      {
        id: "s2",
        status: "Aplicada",
        descricao: "O horário de sábado está errado.",
        decisao: "Corrigimos o horário.",
        criadaEm: "2026-12-20T10:00:00.000Z",
      },
    ])
    const html = renderizar(cliente, createElement(Verbete))
    expect(html).toContain("Minhas sugestões")
    expect(html).toContain("Recebida")
    expect(html).toContain("O telefone mudou.")
    expect(html).toContain("Aplicada")
    expect(html).toContain("Corrigimos o horário.")
  })

  it("falha ao ler o verbete não vira referência vazia; 503 diz serviço indisponível", () => {
    const cliente = clienteDeTela()
    comErro(cliente, chaveDoVerbete(CONTA, ID), new FalhaDaApi("indisponivel", 503))
    const html = renderizar(cliente, createElement(Verbete))
    expect(html).toContain("Serviço indisponível")
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("Referência não encontrada")
  })
})

describe("Salvos: seção do Guia", () => {
  it("mostra referências salvas do Guia e o vazio oferece Ver o Guia", () => {
    const cliente = clienteDeTela()
    cliente.setQueryData(chaveDosSalvos(CONTA), [
      entrada({ nome: "Escola Modelo", categoria: "school" }),
    ])
    const html = renderizar(cliente, createElement(GuiaSalvos))
    expect(html).toContain("Guia")
    expect(html).toContain("Escola Modelo")
    expect(html).toContain("Colégio")

    const vazio = clienteDeTela()
    vazio.setQueryData(chaveDosSalvos(CONTA), [])
    const htmlVazio = renderizar(vazio, createElement(GuiaSalvos))
    expect(htmlVazio).toContain("Você ainda não salvou referências do Guia.")
    expect(htmlVazio).toContain("Ver o Guia")
  })

  it("falha na leitura mostra erro com tentar de novo, não o vazio (negativo)", () => {
    const cliente = clienteDeTela()
    comErro(cliente, chaveDosSalvos(CONTA), new FalhaDaApi("indisponivel", 503))
    const html = renderizar(cliente, createElement(GuiaSalvos))
    expect(html).toContain("Suas referências do Guia não carregaram")
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("Você ainda não salvou referências do Guia.")
  })
})
