import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { DELETE, POST } from "web/app/api/app/negocios/[id]/salvo/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const ID = "10000000-0000-4000-8000-000000000001"
const USER = "10000000-0000-4000-8000-000000000002"
const context = { params: Promise.resolve({ id: ID }) }
const resolver = vi.mocked(resolverSessaoDaRequisicao)

function pedido(method: "POST" | "DELETE", origin = "http://localhost:3000") {
  return new NextRequest(`http://localhost:3000/api/app/negocios/${ID}/salvo`, {
    method,
    headers: { origin, "x-bivaque-app": "bivaque-spa" },
  })
}

function autenticar(visivel = true, permitido = true, codigo?: string) {
  const insert = vi.fn().mockResolvedValue({ error: codigo ? { code: codigo } : null })
  const del = vi.fn().mockReturnValue({
    eq: () => ({ eq: () => Promise.resolve({ error: null }) }),
  })
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: vi.fn().mockResolvedValue({ data: visivel ? { id: ID } : null, error: null }),
    insert,
    delete: del,
  }
  const client = {
    rpc: vi.fn().mockResolvedValue({ data: permitido, error: null }),
    from: vi.fn().mockReturnValue(query),
  }
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: USER, appMetadata: {} },
    cliente: client,
    cabecalhos: {},
  } as never)
  return { client, insert, del }
}

describe("salvar negócio", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
  })

  it("exige sessão e porta de escrita", async () => {
    expect((await POST(pedido("POST"), context)).status).toBe(401)
    const mock = autenticar()
    expect((await POST(pedido("POST", "https://fora.example.invalid"), context)).status).toBe(403)
    expect(mock.client.from).not.toHaveBeenCalled()
  })

  it("salva pela sessão e trata repetição como sucesso", async () => {
    const mock = autenticar(true, true, "23505")
    const resposta = await POST(pedido("POST"), context)
    expect(await resposta.json()).toEqual({ salvo: true })
    expect(mock.insert).toHaveBeenCalledWith({ provider_id: ID })
  })

  it("remove pela sessão e rejeita ficha fora do alcance", async () => {
    const mock = autenticar()
    expect(await (await DELETE(pedido("DELETE"), context)).json()).toEqual({ salvo: false })
    expect(mock.del).toHaveBeenCalled()
    const fora = autenticar(false)
    expect((await POST(pedido("POST"), context)).status).toBe(404)
    expect(fora.insert).not.toHaveBeenCalled()
  })

  it("respeita veto de escrita", async () => {
    const mock = autenticar(true, false)
    expect((await POST(pedido("POST"), context)).status).toBe(403)
    expect(mock.insert).not.toHaveBeenCalled()
  })
})
