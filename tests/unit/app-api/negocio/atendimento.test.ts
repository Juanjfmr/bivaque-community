import { readFileSync } from "node:fs"
import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => {
    throw new Error("service_role não é permitido nesta rota")
  },
}))

import { OPTIONS, PATCH } from "web/app/api/app/negocio/atendimento/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { FORMAS_DE_PAGAMENTO, MODOS_DE_ATENDIMENTO } from "web/lib/providers/app-atendimento"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const FICHA = "10000000-0000-4000-8000-000000000001"
const USER = "10000000-0000-4000-8000-000000000010"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}

function autenticar(opcoes: { semFicha?: boolean; erro?: { code: string; message: string } } = {}) {
  const rpc = vi.fn(async (nome: string, _args: unknown) => {
    if (nome === "provider_pauses")
      return {
        data: [{ provider_id: FICHA, closed_today: true, back_on: null }],
        error: null,
      }
    return { data: null, error: opcoes.erro ?? null }
  })
  const consulta: Record<string, unknown> = {}
  consulta["select"] = () => consulta
  consulta["eq"] = () => consulta
  consulta["maybeSingle"] = async () => ({
    data: opcoes.semFicha
      ? null
      : { id: FICHA, service_modes: ["retirada", "entrega"], payment_methods: ["dinheiro", "pix"] },
    error: null,
  })
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: USER, email: "membro@example.invalid", appMetadata: {} },
    cliente: { from: () => consulta, rpc },
    cabecalhos: {},
  } as never)
  return rpc
}

function req(corpo: unknown, cabecalhos: HeadersInit = headers) {
  return new NextRequest("http://localhost:3000/api/app/negocio/atendimento", {
    method: "PATCH",
    headers: cabecalhos,
    body: JSON.stringify(corpo),
  })
}

beforeEach(() => vi.clearAllMocks())

describe("F07 — pausa, como atende e pagamento do próprio negócio", () => {
  it("sem sessão é 401 e sem Origin permitido é 403, sem tocar o banco", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await PATCH(req({ hojeNaoAtendo: true }))).status).toBe(401)
    const rpc = autenticar()
    const fora = { ...headers, origin: "https://outro.example" }
    expect((await PATCH(req({ hojeNaoAtendo: true }, fora))).status).toBe(403)
    expect(rpc).not.toHaveBeenCalled()
    expect(OPTIONS(req({})).status).toBe(204)
  })

  it("grava pela RPC da sessão com o id da ficha do BANCO, uma mudança por vez", async () => {
    const casos: [unknown, string, unknown][] = [
      [{ hojeNaoAtendo: true }, "set_business_closed_today", { p_closed: true }],
      [{ voltaEm: "2027-01-10" }, "set_business_away", { p_back_on: "2027-01-10" }],
      [{ voltaEm: null }, "set_business_away", { p_back_on: null }],
      [
        { modos: ["entrega", "entrega"] },
        "set_business_service_options",
        { p_service_modes: ["entrega"], p_payment_methods: null },
      ],
      [
        { pagamentos: ["pix"] },
        "set_business_service_options",
        { p_service_modes: null, p_payment_methods: ["pix"] },
      ],
    ]
    for (const [corpo, nome, args] of casos) {
      const rpc = autenticar()
      const resposta = await PATCH(req(corpo))
      expect(resposta.status).toBe(200)
      expect(rpc).toHaveBeenNthCalledWith(1, nome, {
        p_provider_id: FICHA,
        ...(args as Record<string, unknown>),
      })
      expect(await resposta.json()).toEqual({
        atendimento: {
          modos: ["entrega", "retirada"],
          pagamentos: ["pix", "dinheiro"],
          pausa: { hoje: true, voltaEm: null },
        },
      })
    }
  })

  it("recusa corpo vazio, com duas mudanças, com id e valor fora das listas", async () => {
    const rpc = autenticar()
    for (const corpo of [
      {},
      { hojeNaoAtendo: true, voltaEm: null },
      { hojeNaoAtendo: true, id: "outra" },
      { hojeNaoAtendo: "sim" },
      { voltaEm: "2027-02-31" },
      { voltaEm: "amanhã" },
      { modos: ["tele"] },
      { pagamentos: ["chave pix 123"] },
      { pagamentos: "pix" },
    ])
      expect((await PATCH(req(corpo))).status, JSON.stringify(corpo)).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it("sem ficha é 404; nível, dono e data recusados pelo banco viram a resposta certa", async () => {
    autenticar({ semFicha: true })
    expect((await PATCH(req({ hojeNaoAtendo: true }))).status).toBe(404)
    autenticar({ erro: { code: "42501", message: "level_two_required" } })
    const nivel = await PATCH(req({ hojeNaoAtendo: true }))
    expect(nivel.status).toBe(403)
    expect(await nivel.json()).toMatchObject({ erro: "nivel-dois-necessario" })
    autenticar({ erro: { code: "42501", message: "only the owner may update this page" } })
    expect((await PATCH(req({ hojeNaoAtendo: true }))).status).toBe(403)
    autenticar({ erro: { code: "22023", message: "segredo do Postgres" } })
    const data = await PATCH(req({ voltaEm: "2020-01-01" }))
    expect(data.status).toBe(400)
    expect(JSON.stringify(await data.json())).not.toContain("Postgres")
  })

  it("as listas da rota são as do CHECK do banco", () => {
    const sql = readFileSync(
      "supabase/migrations/20261226020000_business_pause_modes_payment.sql",
      "utf8",
    )
    const listas = [...sql.matchAll(/<@ array\[([^\]]+)\]/g)].map((achado) =>
      [...(achado[1] ?? "").matchAll(/'([^']+)'/g)].map((item) => item[1]),
    )
    expect(listas).toEqual([[...MODOS_DE_ATENDIMENTO], [...FORMAS_DE_PAGAMENTO]])
  })
})
