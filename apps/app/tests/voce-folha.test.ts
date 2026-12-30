import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ProvedorDeAvisos } from "@/src/ds"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"
import { Voce } from "@/src/telas/Voce"
import { OpcaoNaFolha, TituloDaOpcao } from "@/src/telas/voce/TituloDaOpcao"
import { chaveDoPerfil } from "@/src/voce/consulta"
import { SECOES_DO_VOCE, tituloDaSecao } from "@/src/voce/opcoes"

const CONTA = "a".repeat(32)
const tela = vi.hoisted(() => ({ rem: 23, busca: "" }))

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouter: () => ({ history: { back: vi.fn(), canGoBack: () => true }, navigate: vi.fn() }),
  useLocation: () => ({ pathname: "/voce", searchStr: tela.busca, state: {} }),
}))
vi.mock("@/src/ds/disposicao", async (original) => {
  const real = await original<typeof import("@/src/ds/disposicao")>()
  return { ...real, useDisposicao: () => real.disposicaoPara(tela.rem) }
})

/* o conteúdo da folha mora num portal, que só existe com DOM: aqui se prova o que fica atrás */
function voce(busca: string, rem = 23, estado: "conta" | "visitante" = "conta"): string {
  Object.assign(tela, { busca, rem })
  const cliente = new QueryClient()
  cliente.setQueryData(CHAVE_DA_SESSAO, { estado, escopo: CONTA, nivel: 1 })
  cliente.setQueryData(chaveDoPerfil(CONTA), {
    perfil: {
      nome: "Ana Souza",
      bio: null,
      cidade: { id: "c1", nome: "Manaus" },
      outbound: null,
      localizacao: { cep: null, definida: false },
      distanciaDisponivel: false,
    },
    contagens: { salvos: 0, anuncios: 0, perguntas: 0, grupos: 0 },
    conta: { exclusaoPendente: false },
  })
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(ProvedorDeAvisos, null, createElement(Voce)),
    ),
  )
}

beforeEach(() => fixarEscopoDaConta(CONTA))

describe("opções do Você como folha no celular", () => {
  it("o resumo continua atrás, parado, e sem o Voltar da página", () => {
    const html = voce("?opcao=conta")
    expect(html).toContain('inert=""')
    expect(html).toContain("Ana Souza")
    expect(html).not.toContain("Voltar para Você")
  })

  it("sem opção, o resumo não fica parado", () => {
    expect(voce("")).not.toContain("inert")
  })

  it("no computador a opção continua ao lado da lista", () => {
    const html = voce("?opcao=conta", 90)
    expect(html).not.toContain("inert")
    expect(html).toContain("Conta e privacidade</h1>")
  })

  it("sem conta, a Ajuda abre como página, sem resumo atrás", () => {
    const html = voce("?opcao=ajuda", 23, "visitante")
    expect(html).not.toContain("inert")
    expect(html).not.toContain("Ana Souza")
  })

  it("a folha dá o título e a tela não o repete", () => {
    const titulo = createElement(TituloDaOpcao, null, "Ajuda")
    expect(renderToStaticMarkup(titulo)).toContain("<h1")
    expect(renderToStaticMarkup(createElement(OpcaoNaFolha, { value: true }, titulo))).toBe("")
    for (const secao of SECOES_DO_VOCE) expect(tituloDaSecao(secao)).not.toBe("")
    expect(tituloDaSecao("verificacao")).toBe("Verificação")
  })
})
