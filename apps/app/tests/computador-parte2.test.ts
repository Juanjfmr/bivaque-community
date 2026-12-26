import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { LinhaNegocio } from "@/src/ds/componentes/LinhaNegocio"
import { LinhaDaConversa } from "@/src/telas/conversas/ListaDeConversas"
import { estadoComOrigemDaCaixa, veioDaCaixa } from "@/src/telas/conversas/origem"
import { ehSecaoDoVoce, OPCOES_DO_MENU_DE_VOCE } from "@/src/voce/opcoes"

const router = vi.hoisted(() => ({
  localizacao: { pathname: "/voce", searchStr: "", search: {} },
  navegar: vi.fn(),
}))

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => router.localizacao,
  useNavigate: () => router.navegar,
}))

beforeEach(() => {
  router.localizacao = { pathname: "/voce", searchStr: "", search: {} }
  router.navegar.mockClear()
})

describe("menu do Você com o atalho de Conversas", () => {
  it("mostra Conversas uma única vez, sem repetir os Atalhos do resumo", () => {
    const menu = OPCOES_DO_MENU_DE_VOCE.filter((opcao) => opcao.id === "conversas")
    expect(menu).toHaveLength(1)
    expect(menu[0]).toMatchObject({ titulo: "Conversas", href: "/conversas", icone: "chat" })
    expect(OPCOES_DO_MENU_DE_VOCE.map((opcao) => opcao.id)).toContain("ajuda")
    expect(OPCOES_DO_MENU_DE_VOCE.map((opcao) => opcao.id)).toContain("guia")
    expect(OPCOES_DO_MENU_DE_VOCE.map((opcao) => opcao.id)).toContain("mudanca")
    expect(OPCOES_DO_MENU_DE_VOCE.map((opcao) => opcao.id)).toContain("meu-negocio")
    expect(OPCOES_DO_MENU_DE_VOCE.map((opcao) => opcao.id)).not.toContain("editar")
    expect(OPCOES_DO_MENU_DE_VOCE.map((opcao) => opcao.id)).not.toContain("contribuicoes")
    expect(OPCOES_DO_MENU_DE_VOCE.map((opcao) => opcao.id)).not.toContain("salvos")
    expect(OPCOES_DO_MENU_DE_VOCE.length).toBe(11)
  })

  it("Conversas é atalho externo, não uma seção interna do Você (negativo)", () => {
    expect(ehSecaoDoVoce("conversas")).toBe(false)
    expect(ehSecaoDoVoce("ajuda")).toBe(true)
  })

  it("o menu renderiza Conversas e marca só a opção aberta com aria-current", async () => {
    const { MenuDeVoce } = await import("@/src/telas/voce/MenuDeVoce")
    router.localizacao = {
      pathname: "/voce",
      searchStr: "?opcao=ajuda",
      search: { opcao: "ajuda" },
    }
    const html = renderToStaticMarkup(createElement(MenuDeVoce))
    expect(html).toContain('data-linha="conversas"')
    expect(html).toContain("Conversas")
    expect(html).toContain('data-linha="ajuda"')
    expect(html.match(/aria-current="true"/g) ?? []).toHaveLength(1)
    expect(html).toMatch(/data-linha="ajuda"[\s\S]*aria-current="true"/)
    expect(html).not.toMatch(/data-linha="conversas"[^>]*aria-current/)
  })
})

describe("origem da conversa aberta pela lista", () => {
  it("marca e reconhece a entrada aberta pela caixa (positivo e negativo)", () => {
    const estado = estadoComOrigemDaCaixa({ outra: 1 })
    expect(veioDaCaixa(estado)).toBe(true)
    expect(estado).toMatchObject({ outra: 1, origem: "caixa" })
    expect(veioDaCaixa(undefined)).toBe(false)
    expect(veioDaCaixa(null)).toBe(false)
    expect(veioDaCaixa({ origem: "outra" })).toBe(false)
    expect(veioDaCaixa("caixa")).toBe(false)
  })
})

describe("itens abertos nas listas com detalhe ao lado", () => {
  it("a linha de negócio marca o item aberto e fica sem marca quando não é o atual", () => {
    const negocio = { nome: "Frio Norte", tipo: "Ar-condicionado" }
    const aberto = renderToStaticMarkup(
      createElement(LinhaNegocio, {
        negocio,
        salvo: false,
        atual: true,
        aoAbrir: () => {},
        aoAlternarSalvo: () => {},
      }),
    )
    expect(aberto).toContain('aria-current="true"')
    const fechado = renderToStaticMarkup(
      createElement(LinhaNegocio, {
        negocio,
        salvo: false,
        atual: false,
        aoAbrir: () => {},
        aoAlternarSalvo: () => {},
      }),
    )
    expect(fechado).not.toContain('aria-current="true"')
  })

  it("a linha de conversa marca a selecionada com aria-current e data-linha", () => {
    const conversa = {
      id: "c1",
      nome: "Ana Souza",
      outroId: "u-ana",
      tipo: "listing",
      contextoId: "a1",
      ultima: "Oi",
      ultimaEm: "2026-12-23T12:00:00.000Z",
      porLer: true,
    }
    const selecionada = renderToStaticMarkup(
      createElement(LinhaDaConversa, {
        conversa,
        selecionada: true,
        aoAbrir: () => {},
      }),
    )
    expect(selecionada).toContain('data-linha="c1"')
    expect(selecionada).toContain('aria-current="true"')
    const outra = renderToStaticMarkup(
      createElement(LinhaDaConversa, {
        conversa: { ...conversa, id: "c2" },
        selecionada: false,
        aoAbrir: () => {},
      }),
    )
    expect(outra).not.toContain('aria-current="true"')
  })
})
