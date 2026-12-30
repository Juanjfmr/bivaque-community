import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { GET, PUT } from "web/app/api/app/voce/bairro/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const PESSOA = "20000000-0000-4000-8000-000000000001"
const OUTRA = "20000000-0000-4000-8000-000000000002"
const URL_DA_ROTA = "http://localhost:3000/api/app/voce/bairro"

const rpc = vi.fn()
const update = vi.fn()
const eq = vi.fn()
const select = vi.fn()
const cidade = vi.fn()
const vinculo = {
  select: () => vinculo,
  eq: (...filtro: unknown[]) => {
    filtrosDoVinculo.push(filtro)
    return vinculo
  },
  limit: () => vinculo,
  maybeSingle: cidade,
}
const filtrosDoVinculo: unknown[][] = []

function entrar() {
  vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: PESSOA, email: "ana@example.invalid" },
    cliente: { rpc, from: (tabela: string) => (tabela === "profiles" ? { update } : vinculo) },
    cabecalhos: {},
  } as never)
}

function pedido(corpo?: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(URL_DA_ROTA, {
    method: corpo === undefined ? "GET" : "PUT",
    headers: {
      origin: "http://localhost:3000",
      "x-bivaque-app": "bivaque-spa",
      "content-type": "application/json",
      ...headers,
    },
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("BIVAQUE_APP_ORIGINS", "")
  entrar()
  rpc.mockResolvedValue({ data: "Centro", error: null })
  filtrosDoVinculo.length = 0
  cidade.mockResolvedValue({ data: { localities: { ibge_code: "1302603" } }, error: null })
  update.mockReturnValue({ eq })
  eq.mockReturnValue({ select })
  select.mockResolvedValue({ data: [{ user_id: PESSOA }], error: null })
})

describe("/api/app/voce/bairro", () => {
  it("lê só o bairro da própria pessoa", async () => {
    const resposta = await GET(pedido())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ bairro: "Centro", cidadeIbge: "1302603" })
    expect(rpc).toHaveBeenCalledWith("get_profile_neighborhood", { p_user_id: PESSOA })
    expect(filtrosDoVinculo).toEqual([
      ["user_id", PESSOA],
      ["kind", "current"],
    ])
  })

  it("sem o código da cidade ainda devolve o bairro", async () => {
    cidade.mockResolvedValueOnce({ data: null, error: { code: "XX000" } })
    const resposta = await GET(pedido())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ bairro: "Centro", cidadeIbge: null })
  })

  it("muda o bairro e o mantém fora do perfil público", async () => {
    const resposta = await PUT(pedido({ bairro: "  São   Lázaro ", userId: OUTRA }))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ bairro: "São Lázaro" })
    expect(update).toHaveBeenCalledWith({ neighborhood: "São Lázaro", show_neighborhood: false })
    expect(eq).toHaveBeenCalledWith("user_id", PESSOA)
  })

  it("apaga com null", async () => {
    const resposta = await PUT(pedido({ bairro: null }))
    expect(await resposta.json()).toEqual({ bairro: null })
    expect(update).toHaveBeenCalledWith({ neighborhood: null, show_neighborhood: false })
  })

  it.each([[{ bairro: "Centro 69000-000" }], [{ bairro: "" }], [{ bairro: 3 }], [{}]])(
    "recusa %j sem gravar",
    async (corpo) => {
      expect((await PUT(pedido(corpo))).status).toBe(400)
      expect(update).not.toHaveBeenCalled()
    },
  )

  it("recusa sem o cabeçalho do app, de outra origem e sem sessão", async () => {
    expect((await PUT(pedido({ bairro: null }, { "x-bivaque-app": "" }))).status).toBe(403)
    expect(
      (await PUT(pedido({ bairro: null }, { origin: "https://fora.example.invalid" }))).status,
    ).toBe(403)
    vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await PUT(pedido({ bairro: null }))).status).toBe(401)
    expect((await GET(pedido())).status).toBe(401)
    expect(update).not.toHaveBeenCalled()
  })

  it("falha do banco é 503 e perfil ausente é 404", async () => {
    select.mockResolvedValueOnce({ data: null, error: { code: "XX000" } })
    expect((await PUT(pedido({ bairro: null }))).status).toBe(503)
    select.mockResolvedValueOnce({ data: [], error: null })
    expect((await PUT(pedido({ bairro: null }))).status).toBe(404)
    rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000" } })
    expect((await GET(pedido())).status).toBe(503)
  })
})
