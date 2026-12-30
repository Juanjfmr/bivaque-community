import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { ProvedorDeAvisos } from "@/src/ds"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { Comunidade } from "@/src/telas/Comunidade"

const tela = vi.hoisted(() => ({ rem: 23, busca: "" }))

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/comunidade", searchStr: tela.busca, state: {} }),
}))
vi.mock("@/src/ds/disposicao", async (original) => {
  const real = await original<typeof import("@/src/ds/disposicao")>()
  return { ...real, useDisposicao: () => real.disposicaoPara(tela.rem) }
})

function comunidade(busca: string, rem = 23): string {
  Object.assign(tela, { busca, rem })
  fixarEscopoDaConta("t".repeat(32))
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(ProvedorDeAvisos, null, createElement(Comunidade)),
    ),
  )
}

describe("busca dos Desapegos na Comunidade", () => {
  it("no celular fica fechada atrás da lupa, como nas Perguntas", () => {
    const html = comunidade("?aba=desapegos")
    expect(html).toContain('aria-label="Buscar na Comunidade"')
    expect(html).not.toContain("Buscar desapego")
  })

  it("com um termo na URL, abre no topo com o termo", () => {
    const html = comunidade("?aba=desapegos&q=sofá")
    expect(html).toContain("Buscar desapego")
    expect(html).toContain('value="sofá"')
    expect(html.match(/id="desapegos-busca"/g)).toHaveLength(1)
    expect(html).not.toContain("Buscar pergunta")
  })

  it("no computador continua aberta na lista, sem lupa (negativo)", () => {
    const html = comunidade("?aba=desapegos", 90)
    expect(html).toContain("Buscar desapego")
    expect(html).not.toContain('aria-label="Buscar na Comunidade"')
  })
})
