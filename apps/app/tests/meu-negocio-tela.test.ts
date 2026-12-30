import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { MinhaFicha } from "@/lib/dados/negocios"
import type { AtendimentoDoNegocio, ContaDoNegocio } from "@/lib/dados/prestador"
import { rotaPeloCaminho, rotaPorNome } from "@/lib/navegacao/rotas"
import { acoesDeCriar } from "@/src/criar/acoes"
import { ProvedorDeAvisos } from "@/src/ds"
import {
  chaveDaContaDoNegocio,
  chaveDaMinhaFicha,
  chaveDoAtendimento,
} from "@/src/meu-negocio/consulta"
import { guardarRascunhoDaParte, limparRascunhos } from "@/src/meu-negocio/rascunho"
import { abaDoCaminho, temColunasProprias } from "@/src/navegacao/abas"
import { chaveDaLista } from "@/src/negocios/consulta"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"
import { MeuNegocio } from "@/src/telas/meu-negocio/MeuNegocio"
import { OPCOES_DE_VOCE } from "@/src/voce/opcoes"

const localizacao = vi.hoisted(() => ({ pathname: "/meu-negocio", searchStr: "" }))

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({
    pathname: localizacao.pathname,
    searchStr: localizacao.searchStr,
    search: {},
  }),
  useParams: () => ({}),
  useRouter: () => ({ history: { back: vi.fn(), canGoBack: () => true } }),
}))

const CONTA = "a".repeat(32)
const CATEGORIAS = [
  { id: "alimentacao", nome: "Alimentação" },
  { id: "beleza", nome: "Beleza" },
] as const

const FICHA: MinhaFicha = {
  id: "10000000-0000-4000-8000-000000000001",
  nome: "Marmitas da Ju",
  categoria: "alimentacao",
  categoriaNome: "Alimentação",
  descricao: "Comida caseira feita na hora.",
  servicos: [{ id: "s1", titulo: "Marmita completa", descricao: null, precoCentavos: 2590 }],
  fotos: [{ id: "f1", url: "https://exemplo/foto.jpg", legenda: "Prato do dia" }],
  horario: "Segunda a sexta, das 8h às 18h",
  bairros: ["Centro", "Flores"],
  modos: ["entrega"],
  pagamentos: ["pix"],
  pausa: null,
}

const CONTA_DO_NEGOCIO: ContaDoNegocio = {
  email: "ju@exemplo.test",
  temFicha: true,
  telefone: "+5592988887777",
  telefonePublico: true,
}

const ATENDIMENTO: AtendimentoDoNegocio = {
  temFicha: true,
  alcanceAtivo: true,
  comunidade: "Vizinhança",
  cidade: "Manaus, AM",
}

function clienteDeTela(opcoes: {
  ficha: MinhaFicha | null
  tipoDaConta?: "membro" | "prestador"
  conta?: ContaDoNegocio
  atendimento?: AtendimentoDoNegocio
}): QueryClient {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
  cliente.setQueryData(chaveDaMinhaFicha(CONTA), {
    ficha: opcoes.ficha,
    categorias: CATEGORIAS,
    tipoDaConta: opcoes.tipoDaConta ?? "membro",
  })
  if (opcoes.conta !== undefined) {
    cliente.setQueryData(chaveDaContaDoNegocio(CONTA), opcoes.conta)
  }
  if (opcoes.atendimento !== undefined) {
    cliente.setQueryData(chaveDoAtendimento(CONTA), opcoes.atendimento)
  }
  return cliente
}

function renderizar(cliente: QueryClient): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(ProvedorDeAvisos, null, createElement(MeuNegocio)),
    ),
  )
}

beforeEach(() => {
  fixarEscopoDaConta(CONTA)
  limparRascunhos(CONTA)
  localizacao.searchStr = ""
})

afterEach(() => {
  limparRascunhos(CONTA)
  vi.unstubAllGlobals()
})

describe("tela de Meu negócio", () => {
  it("quem não tem ficha procura o próprio negócio antes, e a falha da busca não trava", () => {
    const cliente = clienteDeTela({ ficha: null })
    cliente.setQueryData(chaveDaLista(CONTA, null), {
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
              indicacoes: 0,
            },
          ],
          categorias: [],
          cidade: "Manaus",
          proximo: null,
          comFotos: 0,
        },
      ],
      pageParams: [null],
    })
    const html = renderizar(cliente)
    expect(html).toContain("Qual é o seu negócio?")
    expect(html).toContain("Já estão no Bivaque")
    expect(html).toContain("Oficina do Zé")
    expect(html).toContain("Meu negócio não está aqui")
    expect(html).not.toContain("Criar minha página")
    const semLista = clienteDeTela({ ficha: null })
    semLista
      .getQueryCache()
      .build(semLista, { queryKey: chaveDaLista(CONTA, null) })
      .setState({ status: "error", error: new Error("rede"), fetchStatus: "idle" })
    const falhou = renderizar(semLista)
    expect(falhou).toContain("Não foi possível carregar os negócios.")
    expect(falhou).toContain("Meu negócio não está aqui")
  })

  it("conta de prestador vai direto ao cadastro da própria página", () => {
    const html = renderizar(clienteDeTela({ ficha: null, tipoDaConta: "prestador" }))
    expect(html).toContain("Crie sua página de negócio")
    expect(html).not.toContain("Qual é o seu negócio?")
  })

  it("quem ainda não tem ficha vê o começo do cadastro com os campos que a API pede", () => {
    localizacao.searchStr = "?novo=1"
    const html = renderizar(clienteDeTela({ ficha: null }))
    expect(html).toContain("Crie sua página de negócio")
    expect(html).toContain("Nome do negócio")
    expect(html).toContain("Categoria")
    expect(html).toContain("Descrição")
    expect(html).toContain("Alimentação")
    expect(html).toContain("Criar minha página")
    expect(html).not.toContain("Partes da página")
    expect(html).not.toContain("férias")
    expect(html).not.toContain("Hoje não atendo")
  })

  it("só com o CPF, criar a página avisa o passo que falta; prestador segue direto", () => {
    localizacao.searchStr = "?novo=1"
    const sessao = { estado: "conta", escopo: CONTA, nivel: 1 }
    const membro = clienteDeTela({ ficha: null })
    membro.setQueryData(CHAVE_DA_SESSAO, sessao)
    const html = renderizar(membro)
    expect(html).toContain("Falta um passo para criar a página do seu negócio")
    expect(html).not.toContain("Criar minha página")
    const prestador = clienteDeTela({ ficha: null, tipoDaConta: "prestador" })
    prestador.setQueryData(CHAVE_DA_SESSAO, sessao)
    expect(renderizar(prestador)).toContain("Criar minha página")
  })

  it("mostra a lista de partes com progresso, estado real e a prévia no celular", () => {
    const html = renderizar(clienteDeTela({ ficha: FICHA, conta: CONTA_DO_NEGOCIO }))
    expect(html).toContain("Meu negócio")
    expect(html).toContain("Sua página está completa")
    expect(html).toContain("Página criada")
    expect(html).toContain("Ver como as famílias veem")
    for (const parte of [
      "Apresentação",
      "O que você faz",
      "Fotos do trabalho",
      "Horário",
      "Bairros atendidos",
      "Telefone",
      "Como atende",
      "Pagamento",
      "Avisos para as famílias",
      "Férias ou pausa",
      "Hoje não atendo",
      "Vale só hoje e desliga sozinho",
    ]) {
      expect(html).toContain(parte)
    }
    // O que o servidor não atende não vira botão nem promessa.
    for (const omitido of [
      "Alcance de atendimento",
      "Mostrar o endereço",
      "Quem chegou",
      "força",
      "OM",
      "vila militar",
    ]) {
      expect(html, omitido).not.toContain(omitido)
    }
  })

  it("pausa em curso aparece no interruptor, na linha de férias e no editor", () => {
    const ficha = { ...FICHA, pausa: { hoje: true, voltaEm: "2027-01-10" } }
    const html = renderizar(clienteDeTela({ ficha, conta: CONTA_DO_NEGOCIO }))
    expect(html).toContain("As famílias já veem. Amanhã volta sozinho")
    expect(html).toContain("Você volta em 10 de janeiro")
    localizacao.searchStr = "?parte=ferias"
    const editor = renderizar(clienteDeTela({ ficha, conta: CONTA_DO_NEGOCIO }))
    expect(editor).toContain("Volto a atender em")
    expect(editor).toContain("Já voltei")
    const semFerias = renderizar(clienteDeTela({ ficha: FICHA, conta: CONTA_DO_NEGOCIO }))
    expect(semFerias).not.toContain("Já voltei")
  })

  it("como atende e pagamento marcam só o que a página já tem", () => {
    localizacao.searchStr = "?parte=pagamento"
    const html = renderizar(clienteDeTela({ ficha: FICHA, conta: CONTA_DO_NEGOCIO }))
    expect(html).toContain("Como as famílias pagam?")
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(4)
  })

  it("a conta de prestador vê o alcance de atendimento", () => {
    const html = renderizar(
      clienteDeTela({
        ficha: FICHA,
        tipoDaConta: "prestador",
        conta: CONTA_DO_NEGOCIO,
        atendimento: ATENDIMENTO,
      }),
    )
    expect(html).toContain("Alcance de atendimento")
    expect(html).toContain("Sua página aparece na busca")
  })

  it("a parte com rascunho avisa que começou e não salvou", () => {
    guardarRascunhoDaParte(CONTA, "horario", { tipo: "horario", texto: "Só sábado" })
    const html = renderizar(clienteDeTela({ ficha: FICHA, conta: CONTA_DO_NEGOCIO }))
    expect(html).toContain("Você começou e não salvou")
  })

  it("alcance desligado avisa na lista e na prévia, com atalho para o Alcance", () => {
    const desligado = {
      ...ATENDIMENTO,
      alcanceAtivo: false,
    }
    const lista = renderizar(
      clienteDeTela({
        ficha: FICHA,
        tipoDaConta: "prestador",
        conta: CONTA_DO_NEGOCIO,
        atendimento: desligado,
      }),
    )
    expect(lista).toContain("Sua página ainda não aparece na busca")
    expect(lista).toContain("Abrir Alcance")
    expect(lista).not.toContain("famílias encontram")

    localizacao.searchStr = "?previa=1"
    const previa = renderizar(
      clienteDeTela({
        ficha: FICHA,
        tipoDaConta: "prestador",
        conta: CONTA_DO_NEGOCIO,
        atendimento: desligado,
      }),
    )
    expect(previa).toContain("Como as famílias veem")
    expect(previa).toContain("Sua página ainda não aparece na busca")
    expect(previa).toContain("Abrir Alcance")
    expect(previa).not.toContain("famílias encontram")
  })

  it("parte aberta e prévia vêm da URL", () => {
    localizacao.searchStr = "?parte=horario"
    const parte = renderizar(clienteDeTela({ ficha: FICHA, conta: CONTA_DO_NEGOCIO }))
    expect(parte).toContain("Horário de atendimento")
    expect(parte).toContain("Salvar horário")
    expect(parte).not.toContain("Partes da página")

    localizacao.searchStr = "?previa=1"
    const previa = renderizar(clienteDeTela({ ficha: FICHA, conta: CONTA_DO_NEGOCIO }))
    expect(previa).toContain("É assim que a sua página aparece.")
  })

  it("conta pendente não vira “não informou telefone” na prévia", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    )
    localizacao.searchStr = "?previa=1"
    const html = renderizar(clienteDeTela({ ficha: FICHA }))
    expect(html).toContain("Carregando o contato...")
    expect(html).not.toContain("ainda não informou telefone")
  })

  it("rotas e entradas: Criar e Você levam a /meu-negocio, com coluna própria no computador", () => {
    expect(rotaPorNome("meu-negocio")).toMatchObject({
      caminho: "/meu-negocio",
      titulo: "Meu negócio",
      dono: "voce",
    })
    expect(rotaPeloCaminho("/meu-negocio")?.nome).toBe("meu-negocio")
    expect(abaDoCaminho("/meu-negocio")).toBe("voce")
    expect(temColunasProprias("/meu-negocio")).toBe(true)
    expect(acoesDeCriar(true).find((acao) => acao.nome === "meu-negocio")?.rotulo).toBe(
      "Cuidar do meu negócio",
    )
    expect(OPCOES_DE_VOCE.find((opcao) => opcao.id === "meu-negocio")).toMatchObject({
      href: "/meu-negocio",
      titulo: "Meu negócio",
    })
  })
})
