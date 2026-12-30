import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { useChamar } from "@/src/negocios/useChamar"
import { fixarEscopoDaConta } from "@/src/sessao/cache"

const mocks = vi.hoisted(() => ({ avisar: vi.fn(), buscarNegocio: vi.fn(), nativo: false }))
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => mocks.nativo } }))
vi.mock("@/src/ds", () => ({ useAvisos: () => mocks.avisar }))
vi.mock("@/lib/dados/negocios", async (original) => ({
  ...(await original<typeof import("@/lib/dados/negocios")>()),
  buscarNegocio: mocks.buscarNegocio,
}))

const abrir = vi.fn()
const trocar = vi.fn()
const LINK = expect.stringMatching(/^https:\/\/wa\.me\/5592981110001\?text=Oi/)

function chamar(id = "n1") {
  let acao: (id: string) => Promise<void> = async () => {}
  function Tela() {
    acao = useChamar().chamar
    return null
  }
  const client = new QueryClient()
  renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(Tela)))
  return acao(id)
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.nativo = false
  fixarEscopoDaConta("a".repeat(32))
  vi.stubGlobal("window", { open: abrir, location: { assign: trocar } })
})
afterEach(() => vi.unstubAllGlobals())

it("lê o número na página do negócio e abre a conversa em outra janela", async () => {
  mocks.buscarNegocio.mockResolvedValue({ telefone: "+5592981110001" })
  const janela = { opener: "app" as unknown }
  abrir.mockReturnValue(janela)
  await chamar()
  expect(mocks.buscarNegocio).toHaveBeenCalledWith("n1", expect.anything())
  expect(abrir).toHaveBeenCalledWith(LINK, "_blank")
  expect(janela.opener).toBeNull()
  expect(trocar).not.toHaveBeenCalled()
})

it("com a janela nova segurada pelo navegador, abre no lugar desta", async () => {
  mocks.buscarNegocio.mockResolvedValue({ telefone: "+5592981110001" })
  abrir.mockReturnValue(null)
  await chamar()
  expect(trocar).toHaveBeenCalledWith(LINK)
})

it("no aplicativo instalado abre uma vez só", async () => {
  mocks.nativo = true
  mocks.buscarNegocio.mockResolvedValue({ telefone: "+5592981110001" })
  abrir.mockReturnValue(null)
  await chamar()
  expect(abrir).toHaveBeenCalledOnce()
  expect(trocar).not.toHaveBeenCalled()
})

it("sem número ou com falha na leitura não abre nada e avisa", async () => {
  mocks.buscarNegocio.mockResolvedValueOnce({ telefone: null })
  await chamar()
  mocks.buscarNegocio.mockRejectedValueOnce(new Error("rede"))
  await chamar()
  expect(abrir).not.toHaveBeenCalled()
  expect(mocks.avisar).toHaveBeenCalledTimes(2)
})
