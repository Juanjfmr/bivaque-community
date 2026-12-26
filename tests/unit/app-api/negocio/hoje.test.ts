import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => {
    throw new Error("service_role não é permitido nesta rota")
  },
}))

import { DELETE, GET, PUT } from "web/app/api/app/negocio/hoje/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const FICHA = "10000000-0000-4000-8000-000000000001"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}
type Erro = { code: string; message: string; hint?: string }

function autenticar(opcoes: { semFicha?: boolean; erro?: Erro } = {}) {
  const rpc = vi.fn(async (nome: string, _args: unknown) =>
    nome === "read_own_day_offer"
      ? { data: [{ id: "o1", body: "Bolo de pote", price_text: "R$ 12", live: true }], error: null }
      : { data: null, error: opcoes.erro ?? null },
  )
  const consulta: Record<string, unknown> = {}
  consulta["select"] = () => consulta
  consulta["eq"] = () => consulta
  consulta["maybeSingle"] = async () => ({
    data: opcoes.semFicha ? null : { id: FICHA },
    error: null,
  })
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: "pessoa" },
    cliente: { from: () => consulta, rpc },
    cabecalhos: {},
  } as never)
  return rpc
}

const req = (method: string, corpo?: unknown, cabecalhos: HeadersInit = headers) =>
  new NextRequest("http://localhost:3000/api/app/negocio/hoje", {
    method,
    headers: cabecalhos,
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
  })
const OFERTA = { texto: "Bolo de pote", preco: "R$ 12" }

beforeEach(() => vi.clearAllMocks())

describe("F07 — o que tem hoje, do próprio negócio", () => {
  it("sem sessão é 401 e escrita sem Origin permitido é 403, sem tocar o banco", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await GET(req("GET"))).status).toBe(401)
    expect((await PUT(req("PUT", OFERTA))).status).toBe(401)
    const rpc = autenticar()
    const fora = { ...headers, origin: "https://outro.example" }
    expect((await PUT(req("PUT", OFERTA, fora))).status).toBe(403)
    expect((await DELETE(req("DELETE", undefined, fora))).status).toBe(403)
    expect(rpc).not.toHaveBeenCalled()
  })

  it("lê, publica e retira com o id da ficha do BANCO", async () => {
    const rpc = autenticar()
    const lida = { oferta: { ...OFERTA, noAr: true } }
    expect(await (await GET(req("GET"))).json()).toEqual(lida)
    const publicada = await PUT(req("PUT", { texto: "  Bolo de pote ", preco: " R$ 12 " }))
    expect(await publicada.json()).toEqual(lida)
    expect(rpc).toHaveBeenCalledWith("publish_day_offer", {
      p_provider_id: FICHA,
      p_body: "Bolo de pote",
      p_price: "R$ 12",
    })
    expect((await DELETE(req("DELETE"))).status).toBe(200)
    expect(rpc).toHaveBeenCalledWith("withdraw_day_offer", { p_provider_id: FICHA })
  })

  it("corpo inválido ou com ficha de outra pessoa é 400, sem tocar o banco", async () => {
    const rpc = autenticar()
    for (const corpo of [
      {},
      { texto: "Bolo" },
      { texto: "a".repeat(81) },
      { texto: "Bolo de pote", preco: "a".repeat(21) },
      { texto: "Bolo de pote", preco: 12 },
      { ...OFERTA, provider_id: FICHA },
    ])
      expect((await PUT(req("PUT", corpo))).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it("cada recusa do banco tem a sua resposta, sem detalhe interno", async () => {
    const casos: [Erro, number][] = [
      [{ code: "23514", message: "provider_day_offers_no_phone" }, 400],
      [{ code: "42501", message: "conta suspensa" }, 403],
      [{ code: "42501", message: "day offer removed by moderation" }, 409],
      [{ code: "P0001", message: "day offer limit", hint: "day_offer_limit" }, 409],
      [{ code: "XX000", message: "segredo" }, 503],
    ]
    for (const [erro, status] of casos) {
      autenticar({ erro })
      const resposta = await PUT(req("PUT", OFERTA))
      expect(resposta.status).toBe(status)
      expect(JSON.stringify(await resposta.json())).not.toMatch(/segredo|provider_day_offers/)
    }
    autenticar({ semFicha: true })
    expect((await PUT(req("PUT", OFERTA))).status).toBe(404)
  })
})
