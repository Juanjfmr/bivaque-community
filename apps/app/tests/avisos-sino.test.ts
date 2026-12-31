import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { chaveDoSino, descontarDoSino, naoLidasDoSino, opcoesDoSino } from "@/src/avisos/sino"
import { chaveDoInicio } from "@/src/inicio/consulta"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { Explorar } from "@/src/telas/explorar/Explorar"

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/", searchStr: "", state: {} }),
}))

const CONTA = "c".repeat(32)
const OUTRA_CONTA = "d".repeat(32)

function explorar(sino?: { naoLidos: number; silencio?: boolean }, escopo = CONTA): string {
  fixarEscopoDaConta(CONTA)
  const cliente = new QueryClient()
  cliente.setQueryData(chaveDoInicio(CONTA, "cidade"), {
    pages: [
      {
        cidade: "Manaus",
        perguntas: [],
        eventos: [],
        anuncios: [],
        negocios: [],
        totalDeNegocios: null,
        negociosDoBairro: null,
        grupos: [],
        proximo: null,
        lente: "cidade",
        bairro: null,
        chegada: null,
      },
    ],
    pageParams: [1],
  })
  if (sino !== undefined) cliente.setQueryData(chaveDoSino(escopo), sino)
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client: cliente }, createElement(Explorar)),
  )
}

afterEach(() => vi.unstubAllGlobals())

describe("sino do Explorar", () => {
  it("com não lidas, tem ponto e diz quantas", () => {
    const html = explorar({ naoLidos: 3 })
    expect(html).toContain('aria-label="Notificações, 3 não lidas"')
    expect(html).toContain("bg-fechado")
    expect(explorar({ naoLidos: 1 })).toContain('aria-label="Notificações, 1 não lida"')
  })

  it.each([
    ["sem não lidas", { naoLidos: 0 }],
    ["no horário de silêncio", { naoLidos: 3, silencio: true }],
    ["sem resposta do servidor", undefined],
  ])("%s, não há ponto nem número", (_caso, sino) => {
    const html = explorar(sino)
    expect(html).toContain('aria-label="Notificações"')
    expect(html).not.toContain("bg-fechado")
  })

  it("não usa o número de outra conta", () => {
    expect(explorar({ naoLidos: 3 }, OUTRA_CONTA)).toContain('aria-label="Notificações"')
  })

  it("lê só um aviso e guarda só a contagem e o silêncio; servidor antigo não tem silêncio", async () => {
    const fetch = vi.fn(
      async () => new Response(JSON.stringify({ avisos: [], proximo: null, naoLidos: 2 })),
    )
    vi.stubGlobal("fetch", fetch)
    const estado = await new QueryClient().fetchQuery(opcoesDoSino(CONTA))
    expect(estado).toEqual({ naoLidos: 2, silencio: false })
    expect(String((fetch.mock.calls as unknown[][])[0]?.[0])).toContain("limite=1")
  })

  it("marcar como lida desce pelo número do servidor, sem passar de zero", async () => {
    const cliente = new QueryClient()
    const chave = chaveDoSino(CONTA)
    cliente.setQueryData(chave, { naoLidos: 3, silencio: false })
    await descontarDoSino(cliente, CONTA, 1)
    expect(cliente.getQueryData(chave)).toEqual({ naoLidos: 2, silencio: false })
    await descontarDoSino(cliente, CONTA, 9)
    expect(naoLidasDoSino(cliente.getQueryData(chave))).toBe(0)
  })
})
