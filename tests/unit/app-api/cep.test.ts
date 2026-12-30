import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/logger", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }))

import { POST } from "web/app/api/app/cep/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { reiniciarJanelasParaTeste, TETO_POR_PESSOA } from "web/lib/geo/limite"
import { log } from "web/lib/logger"

const PESSOA = "20000000-0000-4000-8000-000000000001"
const CEP = "69078000"

const tabelas: string[] = []
const cidade = vi.fn()
const buscar = vi.fn()
const vinculo = {
  select: () => vinculo,
  eq: () => vinculo,
  limit: () => vinculo,
  maybeSingle: cidade,
}

function pedido(corpo: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost:3000/api/app/cep", {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
      "x-bivaque-app": "bivaque-spa",
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(corpo),
  })
}

function fonte(corpo: Record<string, unknown>, status = 200) {
  buscar.mockImplementation(async () => new Response(JSON.stringify(corpo), { status }))
}

beforeEach(() => {
  vi.clearAllMocks()
  tabelas.length = 0
  reiniciarJanelasParaTeste()
  vi.stubEnv("BIVAQUE_APP_ORIGINS", "")
  vi.stubEnv("GOOGLE_MAPS_API_KEY", "chave-de-teste")
  vi.stubGlobal("fetch", buscar)
  vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: PESSOA, email: "ana@example.invalid" },
    cliente: {
      from: (tabela: string) => {
        tabelas.push(tabela)
        return vinculo
      },
    },
    cabecalhos: {},
  } as never)
  cidade.mockResolvedValue({
    data: { localities: { city_name: "Manaus", state_code: "AM" } },
    error: null,
  })
  fonte({ cep: CEP, city: "MANAUS", state: "AM", neighborhood: " Flores " })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("POST /api/app/cep", () => {
  it("devolve só o bairro e manda à BrasilAPI só os oito números", async () => {
    const resposta = await POST(pedido({ cep: "69078-000" }))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ estado: "achado", bairro: "Flores" })
    expect(buscar).toHaveBeenCalledTimes(1)
    const [url, opcoes] = buscar.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`https://brasilapi.com.br/api/cep/v2/${CEP}`)
    expect(opcoes.headers).toEqual({ accept: "application/json" })
    expect(opcoes.body).toBeUndefined()
  })

  it("não grava nem registra o CEP", async () => {
    await POST(pedido({ cep: CEP }))
    fonte({}, 500)
    await POST(pedido({ cep: CEP }))
    expect(new Set(tabelas)).toEqual(new Set(["locality_memberships"]))
    expect(JSON.stringify(vi.mocked(log.error).mock.calls)).not.toContain(CEP)
  })

  it("CEP de outra cidade avisa, também quando o nome da cidade se repete no país", async () => {
    fonte({ cep: CEP, city: "Belém", state: "PA", neighborhood: "Marco" })
    expect(await (await POST(pedido({ cep: CEP }))).json()).toEqual({
      estado: "outra-cidade",
      cidade: "Belém",
      uf: "PA",
      esperada: "Manaus",
    })
    fonte({ cep: CEP, city: "Manaus", state: "SP", neighborhood: "Centro" })
    expect(await (await POST(pedido({ cep: CEP }))).json()).toMatchObject({
      estado: "outra-cidade",
      uf: "SP",
    })
  })

  it("separa CEP sem bairro, CEP que não existe e fonte fora do ar", async () => {
    fonte({ cep: CEP, city: "Manaus", state: "AM", neighborhood: "" })
    expect(await (await POST(pedido({ cep: CEP }))).json()).toEqual({ estado: "sem-bairro" })
    fonte({}, 404)
    expect(await (await POST(pedido({ cep: CEP }))).json()).toEqual({ estado: "nao-encontrado" })
    fonte({}, 500)
    expect((await POST(pedido({ cep: CEP }))).status).toBe(503)
    expect(buscar).toHaveBeenCalledTimes(3)
  })

  it("para no limite por pessoa, sem chamar a fonte", async () => {
    for (let vez = 0; vez < TETO_POR_PESSOA; vez += 1) await POST(pedido({ cep: CEP }))
    buscar.mockClear()
    const resposta = await POST(pedido({ cep: CEP }))
    expect(resposta.status).toBe(429)
    expect(resposta.headers.get("retry-after")).not.toBeNull()
    expect(buscar).not.toHaveBeenCalled()
  })

  it("recusa sem conta, sem cidade, de outra origem e CEP torto, sem chamar a fonte", async () => {
    expect((await POST(pedido({ cep: "6907800" }))).status).toBe(400)
    expect((await POST(pedido({}))).status).toBe(400)
    expect((await POST(pedido({ cep: CEP }, { "x-bivaque-app": "" }))).status).toBe(403)
    expect(
      (await POST(pedido({ cep: CEP }, { origin: "https://fora.example.invalid" }))).status,
    ).toBe(403)
    cidade.mockResolvedValueOnce({ data: null, error: null })
    expect((await POST(pedido({ cep: CEP }))).status).toBe(403)
    vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await POST(pedido({ cep: CEP }))).status).toBe(401)
    expect(buscar).not.toHaveBeenCalled()
  })
})
