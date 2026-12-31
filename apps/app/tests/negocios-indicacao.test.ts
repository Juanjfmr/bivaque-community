import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { Indicacao, MinhaIndicacao, PaginaDeIndicacoes } from "@/lib/dados/indicacoes"
import { chaveDaFicha, chaveDaLista } from "@/src/negocios/consulta"
import { mensagemDaFalha } from "@/src/negocios/falha"
import {
  acaoDeIndicar,
  acaoDoEnvioDaIndicacao,
  bairroDaIndicacao,
  chaveDasIndicacoes,
  diaDaIndicacao,
  entradasDaListaDeIndicacoes,
  formularioInicialDaIndicacao,
  invalidarDepoisDeEscrever,
  juntarIndicacoes,
  notaDaIndicacao,
  TEXTO_DA_INDICACAO_SEM_NOTA,
  TEXTO_DA_INDICACAO_SUMIU,
  totalDeFamilias,
} from "@/src/negocios/indicacoes"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { QuemJaIndicou, SecaoDeIndicacao, VozesDasFamilias } from "@/src/telas/negocios/Indicacao"

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/negocio/x", searchStr: "", state: {} }),
}))

const CONTA = "a".repeat(32)
const ID = "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60"

function pagina(partes: Partial<PaginaDeIndicacoes> = {}): PaginaDeIndicacoes {
  return {
    total: 0,
    situacao: "nenhuma",
    podeIndicar: true,
    podeEditar: false,
    podeEscreverNota: true,
    minhaIndicacao: null,
    indicacoes: [],
    proximo: null,
    ...partes,
  }
}

function nota(partes: Partial<Indicacao> = {}): Indicacao {
  return {
    id: "n1",
    nota: "Atendeu bem e no combinado.",
    bairro: "Flores",
    dia: "2026-12-23",
    ...partes,
  }
}

function minha(partes: Partial<MinhaIndicacao> = {}): MinhaIndicacao {
  return {
    id: "i0",
    nota: "Bom serviço.",
    bairro: "Flores",
    dia: "2026-12-23",
    mostrarBairro: true,
    notaOcultada: false,
    ...partes,
  }
}

function clienteDeTela(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
}

function clienteComPaginas(paginas: readonly PaginaDeIndicacoes[]): QueryClient {
  const cliente = clienteDeTela()
  cliente.setQueryData(chaveDasIndicacoes(CONTA, ID), {
    pages: [...paginas],
    pageParams: paginas.map(() => null),
  })
  return cliente
}

function clienteComErro(erro: Error): QueryClient {
  const cliente = clienteDeTela()
  const query = cliente.getQueryCache().build(cliente, {
    queryKey: chaveDasIndicacoes(CONTA, ID),
  })
  query.setState({ status: "error", error: erro, fetchStatus: "idle" })
  return cliente
}

function renderizar(cliente: QueryClient): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(SecaoDeIndicacao, {
        negocioId: ID,
        negocioNome: "Climatiza",
        folha: null,
        setFolha: () => {},
      }),
    ),
  )
}

function renderizarVozes(cliente: QueryClient): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(VozesDasFamilias, { negocioId: ID, abrir: () => {} }),
    ),
  )
}

/** O conteúdo da folha "Quem já indicou", que só monta quando a pessoa abre. */
function renderizarLista(
  indicacoes: readonly Indicacao[],
  opcoes: { minhaId?: string; mais?: boolean; falhou?: boolean } = {},
): string {
  return renderToStaticMarkup(
    createElement(QuemJaIndicou, {
      notas: entradasDaListaDeIndicacoes(indicacoes),
      minhaId: opcoes.minhaId,
      consulta: {
        hasNextPage: opcoes.mais ?? false,
        isFetchNextPageError: opcoes.falhou ?? false,
        isFetchingNextPage: false,
        fetchNextPage: vi.fn(),
      },
      aoDenunciar: () => {},
    }),
  )
}

beforeEach(() => {
  fixarEscopoDaConta(CONTA)
})

afterEach(() => {
  vi.unstubAllGlobals()
  onlineManager.setOnline(true)
})

describe("regras da indicação", () => {
  it("junta páginas sem repetir id, mantendo total e cursor da última", () => {
    const juntada = juntarIndicacoes([
      pagina({ total: 3, indicacoes: [nota({ id: "a" }), nota({ id: "b" })], proximo: "c2" }),
      pagina({ total: 3, indicacoes: [nota({ id: "b" }), nota({ id: "c" })], proximo: null }),
    ])
    expect(juntada?.total).toBe(3)
    expect(juntada?.indicacoes.map((item) => item.id)).toEqual(["a", "b", "c"])
    expect(juntada?.proximo).toBeNull()
    expect(juntarIndicacoes([])).toBeNull()
  })

  it("total em famílias nunca é zero na tela", () => {
    expect(totalDeFamilias(0)).toBeNull()
    expect(totalDeFamilias(-1)).toBeNull()
    expect(totalDeFamilias(1)).toBe("1 família indica")
    expect(totalDeFamilias(3)).toBe("3 famílias indicam")
  })

  it("dia da indicação não pula de fuso e valor torto vira vazio (negativo)", () => {
    const dia = diaDaIndicacao("2026-12-23")
    expect(dia).toContain("23")
    expect(dia).toContain("2026")
    expect(dia).not.toContain("22")
    expect(diaDaIndicacao("2026-13-40")).toBe("")
    expect(diaDaIndicacao("23/12/2026")).toBe("")
  })

  it("nota vazia é ausência e bairro militar nunca aparece", () => {
    expect(notaDaIndicacao("  oi  ")).toBe("oi")
    expect(notaDaIndicacao("   ")).toBeNull()
    expect(notaDaIndicacao(null)).toBeNull()
    expect(bairroDaIndicacao(" Flores ")).toBe("Flores")
    expect(bairroDaIndicacao("")).toBeNull()
    expect(bairroDaIndicacao(null)).toBeNull()
    expect(bairroDaIndicacao("Vila Militar de Ajuricaba")).toBeNull()
    expect(bairroDaIndicacao("vila militar")).toBeNull()
  })

  it("409 de indicação removida ou nota ocultada tem texto claro e sem acusar", () => {
    const removida = mensagemDaFalha(
      new FalhaDaApi("conflito", 409, "indicacao-removida"),
      "indicacao",
    )
    expect(removida).toContain("retirada")
    expect(removida).toContain("pode indicar de novo")
    const ocultada = mensagemDaFalha(new FalhaDaApi("conflito", 409, "nota-ocultada"), "indicacao")
    expect(ocultada).toContain("ocultada pela moderação")
    expect(ocultada).toContain("sem texto")
    expect(
      mensagemDaFalha(new FalhaDaApi("conflito", 409, "familia-ja-indicou"), "indicacao"),
    ).toBe("Sua família já indicou este negócio.")
    expect(mensagemDaFalha(new FalhaDaApi("conflito", 409, "ja-denunciada"), "denuncia")).toBe(
      "Você já denunciou esta nota.",
    )
    for (const texto of [removida, ocultada]) {
      expect(texto).not.toMatch(/culpa|violou|abuso|mentiu/i)
    }
  })

  it("formulário nasce com bairro desligado e, ao editar, parte do que existia", () => {
    expect(formularioInicialDaIndicacao(null)).toEqual({ nota: "", mostrarBairro: false })
    expect(formularioInicialDaIndicacao(minha({ nota: "Bom", mostrarBairro: true }))).toEqual({
      nota: "Bom",
      mostrarBairro: true,
    })
    expect(formularioInicialDaIndicacao(minha({ nota: null, mostrarBairro: false }))).toEqual({
      nota: "",
      mostrarBairro: false,
    })
  })

  it("503 e recusa de escrita não prometem envio automático", () => {
    expect(mensagemDaFalha(new FalhaDaApi("indisponivel", 503), "indicacao")).toBe(
      "O serviço está indisponível agora. Tente de novo em instantes.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("recusado", 403), "indicacao")).toBe(
      "Sua conta não pode indicar este negócio.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("rede", 0), "indicacao")).toBe(
      "Sem conexão. Confira a internet e tente de novo.",
    )
  })

  it("inválida seção, ficha e lista da conta e negócio depois de escrever", () => {
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDasIndicacoes(CONTA, ID), { pages: [pagina()], pageParams: [null] })
    cliente.setQueryData(chaveDaFicha(CONTA, ID), { id: ID })
    cliente.setQueryData(chaveDaLista(CONTA, null), { pages: [], pageParams: [] })
    const outroNegocio = "8f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f61"
    const outraConta = "b".repeat(32)
    cliente.setQueryData(chaveDasIndicacoes(CONTA, outroNegocio), {
      pages: [pagina()],
      pageParams: [null],
    })
    cliente.setQueryData(chaveDaLista(outraConta, null), { pages: [], pageParams: [] })

    invalidarDepoisDeEscrever(cliente, CONTA, ID)

    expect(cliente.getQueryState(chaveDasIndicacoes(CONTA, ID))?.isInvalidated).toBe(true)
    expect(cliente.getQueryState(chaveDaFicha(CONTA, ID))?.isInvalidated).toBe(true)
    expect(cliente.getQueryState(chaveDaLista(CONTA, null))?.isInvalidated).toBe(true)
    expect(cliente.getQueryState(chaveDasIndicacoes(CONTA, outroNegocio))?.isInvalidated).not.toBe(
      true,
    )
    expect(cliente.getQueryState(chaveDaLista(outraConta, null))?.isInvalidated).not.toBe(true)
  })
})

describe("seção de indicação na ficha", () => {
  it("estado nenhuma com zero famílias mostra convite curto e nunca 0", () => {
    const html = renderizar(clienteComPaginas([pagina({ total: 0 })]))
    expect(html).toContain("Ainda sem indicações")
    expect(html).toContain("Sua indicação ajuda outras famílias.")
    expect(html).toContain("Já usei, indico")
    expect(html).not.toMatch(/\b0 famílias?\b/)
  })

  it("estado minha mostra editar e a nota, sem botão de denunciar a própria", () => {
    const propria = minha({ id: "i1", nota: "Fizeram certo." })
    const html = renderizar(
      clienteComPaginas([
        pagina({
          total: 1,
          situacao: "minha",
          podeIndicar: false,
          podeEditar: true,
          minhaIndicacao: propria,
          indicacoes: [propria],
        }),
      ]),
    )
    expect(html).toContain("1 família indica")
    expect(html).toContain("Você indicou.")
    expect(html).toContain("Sua família indicou")
    expect(html).not.toContain("Já usei, indico")
    expect(html).toContain("Fizeram certo.")
    expect(html).toContain("Sua nota aparece sem seu nome")
    expect(renderizarLista([propria], { minhaId: "i1" })).not.toContain(">Denunciar<")
  })

  it("nota ocultada avisa sem acusar e mantém a indicação contando", () => {
    const html = renderizar(
      clienteComPaginas([
        pagina({
          total: 1,
          situacao: "minha",
          podeIndicar: false,
          podeEditar: true,
          minhaIndicacao: minha({ nota: null, notaOcultada: true }),
        }),
      ]),
    )
    expect(html).toContain("Sua nota não está mais visível; a indicação continua contando.")
  })

  it("outra pessoa da família: Sua família já indicou, sem dizer quem", () => {
    const deOutro = { ...nota({ id: "i2" }), autor: "Fulano", author_user_id: "user-1" }
    const html = renderizar(
      clienteComPaginas([
        pagina({
          total: 2,
          situacao: "outra-da-familia",
          podeIndicar: false,
          podeEditar: false,
          indicacoes: [deOutro as Indicacao],
        }),
      ]),
    )
    expect(html).toContain("Sua família já indicou este negócio.")
    expect(html).not.toContain("Já usei, indico")
    expect(html).not.toContain("Fulano")
    expect(html).not.toContain("user-1")
  })

  it("não pode indicar explica sem oferecer o botão", () => {
    const html = renderizar(clienteComPaginas([pagina({ total: 1, podeIndicar: false })]))
    expect(html).toContain("Sua conta não pode indicar este negócio.")
    expect(html).not.toContain("Já usei, indico")
  })

  it("nota vetada mostra só o voto com frase neutra", () => {
    const html = renderizar(
      clienteComPaginas([pagina({ total: 0, podeIndicar: true, podeEscreverNota: false })]),
    )
    expect(html).toContain(TEXTO_DA_INDICACAO_SEM_NOTA)
    expect(html).toContain("Já usei, indico")
  })

  it("lista notas com bairro e dia, Ver mais pelo cursor e denúncia na nota alheia", () => {
    const html = renderizarLista([nota({ id: "a1" })], { mais: true })
    expect(html).toContain("Atendeu bem e no combinado.")
    expect(html).toContain("Família de Flores")
    expect(html).toContain("2026")
    expect(html).toContain("Ver mais")
    expect(html).toContain(">Denunciar<")
  })

  it("a nota alheia abre a ficha; a minha e a sem texto ficam fora das falas (negativo)", () => {
    const propria = minha({ id: "i1", nota: "Fizeram certo." })
    const html = renderizarVozes(
      clienteComPaginas([
        pagina({
          total: 4,
          situacao: "minha",
          minhaIndicacao: propria,
          indicacoes: [
            propria,
            nota({ id: "a1" }),
            nota({ id: "a2", nota: null }),
            nota({ id: "a3", nota: "Chegou no horário.", bairro: "Vila Militar" }),
          ],
        }),
      ]),
    )
    expect(html).toContain("Atendeu bem e no combinado.")
    expect(html).toContain("Família de Flores")
    expect(html).toContain("Uma família, em uma indicação")
    expect(html).not.toContain("Fizeram certo.")
    expect(html).not.toContain("Militar")
    expect(renderizarVozes(clienteComPaginas([pagina()]))).toBe("")
  })

  it("quem chamou e não respondeu é perguntado se deu certo; os outros, não", () => {
    const html = renderizar(clienteComPaginas([pagina({ chamou: true })]))
    expect(html).toContain("Deu certo com Climatiza?")
    expect(html).toContain("Deu certo, indico")
    expect(html).toContain("Não deu")
    for (const partes of [
      {},
      { chamou: true, podeIndicar: false },
      { chamou: true, situacao: "outra-da-familia" as const },
    ]) {
      const outra = renderizar(clienteComPaginas([pagina(partes)]))
      expect(outra).not.toContain("Deu certo")
      expect(outra).not.toContain("Não deu")
    }
  })

  it("a ação de indicar segue a situação da família", () => {
    expect(acaoDeIndicar(null)).toBeNull()
    expect(acaoDeIndicar(pagina())).toBe("indicar")
    expect(acaoDeIndicar(pagina({ podeIndicar: false }))).toBeNull()
    const dona = { situacao: "minha", podeEditar: true } as const
    expect(acaoDeIndicar(pagina({ ...dona, minhaIndicacao: minha() }))).toBe("editar")
    expect(acaoDeIndicar(pagina(dona))).toBeNull()
    expect(acaoDeIndicar(pagina({ situacao: "outra-da-familia" }))).toBeNull()
  })

  it("bairro de vila militar não aparece na lista (negativo)", () => {
    const html = renderizarLista([nota({ bairro: "Vila Militar de Ajuricaba" })])
    expect(html).not.toContain("Militar")
    expect(html).not.toContain("Ajuricaba")
    expect(html).not.toContain("Família de")
  })

  it("falha ao carregar mais notas mantém as notas e oferece Tentar de novo", () => {
    const html = renderizarLista([nota({ id: "a1" })], { mais: true, falhou: true })
    expect(html).toContain("Atendeu bem e no combinado.")
    expect(html).toContain("Não foi possível carregar mais notas.")
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("Ver mais")
  })
})

describe("seção de indicação: carregando, erro, sem conexão e 503", () => {
  it("carrega com esqueleto antes dos dados", () => {
    const html = renderizar(clienteDeTela())
    expect(html).toContain("Indicações")
    expect(html).toContain("animate-pulse")
  })

  it("403 vira sem permissão com o motivo", () => {
    const html = renderizar(clienteComErro(new FalhaDaApi("recusado", 403, "sem-cidade")))
    expect(html).toContain("Não foi possível ver as indicações")
    expect(html).toContain("Escolha a sua cidade para ver os negócios de lá.")
  })

  it("erro de rede pede tentativa manual sem prometer reenvio", () => {
    const html = renderizar(clienteComErro(new FalhaDaApi("rede", 0)))
    expect(html).toContain("Sem conexão")
    expect(html).toContain("Confira a internet e tente de novo.")
    expect(html).not.toContain("sai sozinho quando a internet voltar")
  })

  it("503 aparece como serviço indisponível", () => {
    const html = renderizar(clienteComErro(new FalhaDaApi("indisponivel", 503)))
    expect(html).toContain("Serviço indisponível")
    expect(html).toContain("Tente de novo em instantes.")
  })

  it("consulta pausada sem dados mostra sem conexão com Tentar de novo", () => {
    onlineManager.setOnline(false)
    const cliente = clienteDeTela()
    const query = cliente.getQueryCache().build(cliente, {
      queryKey: chaveDasIndicacoes(CONTA, ID),
    })
    query.setState({ status: "pending", fetchStatus: "paused", data: undefined, error: null })
    const html = renderizar(cliente)
    expect(html).toContain("Sem conexão")
    expect(html).toContain("Tentar de novo")
  })
})

describe("indicações sem nota e lista de quem já indicou", () => {
  it("com bairro autorizado aparece como Uma família de bairro indica, com o dia", () => {
    const html = renderizarLista([
      nota({ id: "b1", nota: null, bairro: "Flores", dia: "2026-12-23" }),
    ])
    expect(html).toContain("Uma família de Flores indica")
    expect(html).toContain("2026")
    expect(html).not.toContain("Denunciar")
  })

  it("sem nota e sem bairro fica só na contagem, sem linha solta", () => {
    const html = renderizar(
      clienteComPaginas([
        pagina({
          total: 2,
          indicacoes: [nota({ id: "x1", nota: null, bairro: null })],
        }),
      ]),
    )
    expect(html).toContain("2 famílias indicam")
    expect(html).not.toContain("Uma família")
    expect(html).not.toContain("Quem já indicou")
  })

  it("bairro que não pode aparecer com nota nula também fica só na contagem (negativo)", () => {
    const html = renderizar(
      clienteComPaginas([
        pagina({
          total: 1,
          indicacoes: [
            nota({ id: "x2", nota: null, bairro: "Vila Militar de Ajuricaba", dia: "2026-12-23" }),
          ],
        }),
      ]),
    )
    expect(html).toContain("1 família indica")
    expect(html).not.toContain("Uma família")
    expect(html).not.toContain("Militar")
    expect(html).not.toContain("Ajuricaba")
  })

  it("há mais páginas: a lista abre mesmo sem nota na primeira", () => {
    const html = renderizar(
      clienteComPaginas([
        pagina({
          total: 3,
          indicacoes: [nota({ id: "x3", nota: null, bairro: null })],
          proximo: "c2",
        }),
      ]),
    )
    expect(html).toContain("Quem já indicou")
  })

  it("a máquina de entradas só inclui quem tem nota ou bairro autorizado", () => {
    const entradas = entradasDaListaDeIndicacoes([
      nota({ id: "a", nota: "Texto", bairro: null }),
      nota({ id: "b", nota: null, bairro: "Flores" }),
      nota({ id: "c", nota: null, bairro: null }),
      nota({ id: "d", nota: null, bairro: "Vila Militar" }),
    ])
    expect(entradas.map((entrada) => entrada.indicacao.id)).toEqual(["a", "b"])
    expect(entradas[0]).toMatchObject({ nota: "Texto", bairro: null })
    expect(entradas[1]).toMatchObject({ nota: null, bairro: "Flores" })
  })

  it("o modo editar/indicar é fixo ao abrir e sumiu nunca vira POST novo", () => {
    const existente = minha()
    expect(acaoDoEnvioDaIndicacao(false, null)).toBe("indicar")
    expect(acaoDoEnvioDaIndicacao(false, existente)).toBe("indicar")
    expect(acaoDoEnvioDaIndicacao(true, existente)).toBe("editar")
    expect(acaoDoEnvioDaIndicacao(true, null)).toBe("sumiu")
    expect(TEXTO_DA_INDICACAO_SUMIU).toContain("não está mais ativa")
    expect(TEXTO_DA_INDICACAO_SUMIU).toContain("indique de novo")
  })
})
