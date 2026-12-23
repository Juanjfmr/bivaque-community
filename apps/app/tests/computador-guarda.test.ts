import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const estado = vi.hoisted(() => ({
  sessao: { data: undefined as unknown, isError: false, error: null as unknown },
  falha: false,
}))

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useLocation: () => ({ pathname: "/comunidade", searchStr: "" }),
}))
vi.mock("@/src/sessao/useSessao", () => ({
  useSessao: () => estado.sessao,
  falhaDaSessaoSemDado: () => estado.falha,
}))
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  lazy: () => () => null,
}))

import { GuardaDeAba } from "@/src/telas/GuardaDeAba"

const GUARDA_ROLANDO = /class="h-full min-h-0 overflow-y-auto"/

function renderizarGuarda() {
  return renderToStaticMarkup(
    // biome-ignore lint/correctness/noChildrenProp: os tipos do React exigem children nas props
    createElement(GuardaDeAba, { rota: "comunidade", children: "conteúdo" }),
  )
}

describe("guarda da aba em janela baixa", () => {
  beforeEach(() => {
    estado.sessao = { data: undefined, isError: false, error: null }
    estado.falha = false
  })

  it("o carregamento fica num contêiner que rola sozinho", () => {
    const html = renderizarGuarda()
    expect(html).toMatch(GUARDA_ROLANDO)
    expect(html).toContain("Carregando")
  })

  it("o convite para entrar fica no contêiner que rola", () => {
    estado.sessao = { data: { estado: "visitante" }, isError: false, error: null }
    const html = renderizarGuarda()
    expect(html).toMatch(GUARDA_ROLANDO)
  })

  it("o erro da sessão fica no contêiner que rola", () => {
    estado.falha = true
    estado.sessao = { data: undefined, isError: true, error: new Error("falhou") }
    const html = renderizarGuarda()
    expect(html).toMatch(GUARDA_ROLANDO)
  })
})
