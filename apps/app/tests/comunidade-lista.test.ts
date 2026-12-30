import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { FiltroDePerguntas, PerguntaDaLista } from "@/lib/dados/perguntas"
import { ProvedorDeAvisos } from "@/src/ds"
import { chaveDaLista } from "@/src/perguntas/consulta"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { ListaDePerguntas } from "@/src/telas/comunidade/ListaDePerguntas"

const CONTA = "a".repeat(32)
const tela = vi.hoisted(() => ({ rem: 23, busca: "" }))

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/comunidade", searchStr: tela.busca, state: {} }),
}))
vi.mock("@/src/ds/disposicao", async (original) => {
  const real = await original<typeof import("@/src/ds/disposicao")>()
  return { ...real, useDisposicao: () => real.disposicaoPara(tela.rem) }
})

function pergunta(id: string, partes: Partial<PerguntaDaLista> = {}): PerguntaDaLista {
  return {
    id,
    titulo: `Pergunta ${id}`,
    assunto: "Serviços",
    criadaEm: "2026-12-20T12:00:00.000Z",
    autor: "Ana",
    autorId: "u-ana",
    propria: false,
    resolvida: false,
    respostas: 0,
    seguem: 0,
    grupo: null,
    destaque: null,
    ...partes,
  }
}

const espera = pergunta("espera")
const antiga = pergunta("antiga")
const pronta = pergunta("pronta", { respostas: 2, resolvida: true })
const minha = pergunta("minha", { propria: true, respostas: 1, resolvida: true })

function lista(
  dados: Partial<Record<FiltroDePerguntas, readonly PerguntaDaLista[]>>,
  { busca = "", rem = 23 } = {},
): string {
  Object.assign(tela, { busca, rem })
  const cliente = new QueryClient()
  for (const [filtro, perguntas] of Object.entries(dados)) {
    cliente.setQueryData(chaveDaLista(CONTA, filtro as FiltroDePerguntas), {
      pages: [{ perguntas, proximo: null, cidade: "Cidade Nova", resolvidas: 0 }],
      pageParams: [null],
    })
  }
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(ProvedorDeAvisos, null, createElement(ListaDePerguntas)),
    ),
  )
}

beforeEach(() => fixarEscopoDaConta(CONTA))

describe("lista da Comunidade sem filtro de situação", () => {
  const cheia = { todas: [espera, pronta], ajuda: [antiga, espera], minhas: [minha] }

  it("só oferece o assunto, no celular e no computador", () => {
    for (const rem of [23, 90]) {
      const html = lista(cheia, { rem })
      expect(html).toContain("Todos os assuntos")
      for (const texto of ["Precisam de ajuda", "Situação", "Resolvidas", "Minhas"]) {
        expect(html).not.toContain(texto)
      }
    }
  })

  it("põe as próprias, o mural e as respondidas nesta ordem, com as resolvidas", () => {
    const html = lista(cheia)
    const ordem = ["Sua pergunta, resolvida", "Ninguém respondeu ainda", "Já têm resposta"]
    const posicoes = ordem.map((texto) => html.indexOf(texto))
    expect(posicoes.every((posicao) => posicao >= 0)).toBe(true)
    expect(posicoes).toEqual([...posicoes].sort((a, b) => a - b))
    expect(html).toContain("Pergunta pronta")
  })

  it("o mural traz a pergunta antiga que a lista ainda não carregou", () => {
    expect(lista(cheia)).toContain("Pergunta antiga")
  })

  it("quem espera e não cabe no mural continua na lista", () => {
    const muitas = Array.from({ length: 8 }, (_, i) => pergunta(`n${i}`))
    const html = lista({ todas: muitas, ajuda: muitas, minhas: [] })
    expect(html).toContain("Também esperam resposta")
    expect(html).toContain("Pergunta n7")
    expect(html).not.toContain("Pergunta n5")
  })

  it("no computador as próprias também vêm primeiro", () => {
    const html = lista(cheia, { rem: 90 })
    expect(html.indexOf("Pergunta minha")).toBeLessThan(html.indexOf("Pergunta espera"))
  })

  it("um link antigo com situação mostra qual é, para dar para tirar", () => {
    const html = lista({ minhas: [minha] }, { busca: "?filtro=minhas" })
    expect(html).toContain("Minhas")
    expect(html).toContain("Pergunta minha")
  })

  it("cidade sem nenhuma pergunta não mostra o assunto", () => {
    const html = lista({ todas: [], ajuda: [], minhas: [] })
    expect(html).toContain("Nenhuma pergunta ainda")
    expect(html).not.toContain("Todos os assuntos")
  })
})
