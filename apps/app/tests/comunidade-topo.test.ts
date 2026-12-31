import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { chaveDaLista as chaveDosDesapegos } from "@/src/desapegos/consulta"
import { FILTROS_DOS_DESAPEGOS_VAZIOS } from "@/src/desapegos/filtros-url"
import { ProvedorDeAvisos } from "@/src/ds"
import { chaveDaLista } from "@/src/perguntas/consulta"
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

function comunidade(busca: string, rem = 23, cliente = new QueryClient()): string {
  Object.assign(tela, { busca, rem })
  fixarEscopoDaConta("a".repeat(32))
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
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

describe("cidade que ainda não tem nada na Comunidade", () => {
  const CONTA = "a".repeat(32)
  function clienteVazio(anuncios: unknown[], perguntas: unknown[] = []) {
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDaLista(CONTA, "todas"), {
      pages: [{ perguntas, proximo: null, cidade: "Manaus", resolvidas: perguntas.length }],
      pageParams: [null],
    })
    cliente.setQueryData(chaveDosDesapegos(CONTA, FILTROS_DOS_DESAPEGOS_VAZIOS), {
      pages: [{ anuncios, proximo: null, cidade: "Manaus" }],
      pageParams: [null],
    })
    return cliente
  }

  it.each([23, 90])("sem pergunta nem desapego, as abas somem (%i rem)", (rem) => {
    const html = comunidade("", rem, clienteVazio([]))
    expect(html).toContain("Nenhuma pergunta ainda")
    expect(html).not.toContain("Seções da Comunidade")
  })

  it("com desapego na cidade as abas ficam: são o caminho até ele (negativo)", () => {
    const html = comunidade("", 23, clienteVazio([{ id: "a1" }]))
    expect(html).toContain("Nenhuma pergunta ainda")
    expect(html).toContain("Seções da Comunidade")
  })

  it("quem abre os Desapegos vê as abas e pode anunciar o primeiro (negativo)", () => {
    expect(comunidade("?aba=desapegos", 90, clienteVazio([]))).toContain("Seções da Comunidade")
  })
})
