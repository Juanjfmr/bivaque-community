import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement, type ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { ProvedorDeAvisos, RodapeFormulario } from "@/src/ds"
import { mensagemDaFalha } from "@/src/negocios/falha"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"
import { Anunciar } from "@/src/telas/comunidade/AnuncioForm"
import { FaltaUmPasso } from "@/src/telas/voce/FaltaUmPasso"
import {
  estadoParaConfirmar,
  lerEstadoParaConfirmar,
  passoQueFalta,
} from "@/src/voce/falta-um-passo"

const CONTA = "a".repeat(32)

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => ({ pathname: "/anunciar", search: {}, searchStr: "", state: {} }),
  useNavigate: () => vi.fn(),
  useRouter: () => ({ history: { back: vi.fn(), canGoBack: () => true }, navigate: vi.fn() }),
  useParams: () => ({}),
}))

function renderizar(nivel: 0 | 1 | 2 | null, elemento: ReactElement): string {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } },
  })
  if (nivel !== null)
    cliente.setQueryData(CHAVE_DA_SESSAO, { estado: "conta", escopo: CONTA, nivel })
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
  // Tela larga: o formulário é uma página, e não uma folha fora do HTML estático.
  vi.stubGlobal("window", { innerWidth: 1280 })
  vi.stubGlobal("document", { documentElement: {} })
  vi.stubGlobal("getComputedStyle", () => ({ fontSize: "16px" }))
})

afterEach(() => vi.unstubAllGlobals())

describe("anunciar avisa antes, e não depois de preencher", () => {
  it("só com o CPF, mostra o passo que falta no lugar do formulário", () => {
    const html = renderizar(1, createElement(Anunciar))
    expect(html).toContain("Falta um passo para anunciar")
    expect(html).toContain("E-mail funcional")
    expect(html).toContain("Documento")
    expect(html).toContain("Agora não")
    expect(html).not.toContain("Colocar fotos")
  })

  it("com a conta confirmada, ou sem a sessão lida, o formulário abre (negativo)", () => {
    for (const nivel of [2, null] as const) {
      const html = renderizar(nivel, createElement(Anunciar))
      expect(html).toContain("Anunciar um desapego")
      expect(html).not.toContain("Falta um passo")
    }
  })
})

describe("o passo que falta", () => {
  it("documento em análise não pede outro documento", () => {
    const passo = passoQueFalta("anunciar", 1, "in_review")
    expect(passo.titulo).toBe("Estamos conferindo seu documento")
    expect(passo.caminhos).toEqual(["email"])
  })

  it("sem vínculo, o caminho é o vínculo e nada diz que o CPF já valeu", () => {
    const html = renderizar(
      0,
      createElement(FaltaUmPasso, {
        acao: "conversar",
        nivel: 0,
        depois: "/anuncio/x",
        cabecalho: (titulo) => titulo,
      }),
    )
    expect(html).toContain("Falta um passo para conversar em particular")
    expect(html).toContain("Confirmar vínculo")
    expect(html).not.toContain("Seu CPF já deixa")
  })

  it("leva o caminho escolhido e o destino de volta, só dentro do app", () => {
    expect(lerEstadoParaConfirmar(estadoParaConfirmar("documento", "/anunciar"))).toEqual({
      comDocumento: true,
      continuarEm: "/anunciar",
    })
    expect(lerEstadoParaConfirmar({ continuarEm: "//fora.invalid" }).continuarEm).toBeNull()
    expect(lerEstadoParaConfirmar(null)).toEqual({ comDocumento: false, continuarEm: null })
  })
})

describe("se o servidor ainda recusar", () => {
  it("o motivo fica junto do botão Publicar", () => {
    const html = renderizar(
      2,
      createElement(RodapeFormulario, { rotulo: "Publicar", erro: "Confirme a conta." }),
    )
    expect(html).toMatch(/role="alert".*Confirme a conta\..*Publicar/s)
    expect(renderizar(2, createElement(RodapeFormulario, { rotulo: "Publicar" }))).not.toContain(
      'role="alert"',
    )
  })

  it("assumir um negócio não fala de foto", () => {
    const falha = new FalhaDaApi("recusado", 403, "nivel-dois-necessario", null)
    expect(mensagemDaFalha(falha, "reivindicacao")).toContain("Assumir um negócio pede")
    expect(mensagemDaFalha(falha, "sugestao")).toContain("Para enviar a foto")
  })
})
