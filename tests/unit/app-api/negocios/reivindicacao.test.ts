import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({ createServerClient: vi.fn() }))

import { POST } from "web/app/api/app/negocios/[id]/reivindicacao/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { createServerClient } from "web/lib/supabase/server"

const ID = "10000000-0000-4000-8000-000000000001"
const context = { params: Promise.resolve({ id: ID }) }
const resolver = vi.mocked(resolverSessaoDaRequisicao)
const service = vi.mocked(createServerClient)

function pedido(tipo = "assumir", origin = "http://localhost:3000") {
  return new NextRequest(`http://localhost:3000/api/app/negocios/${ID}/reivindicacao`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", "x-bivaque-app": "bivaque-spa" },
    body: JSON.stringify({
      tipo,
      contato: "pessoa@example.invalid",
      mensagem: "Contato para retorno",
    }),
  })
}

function corpoCru(body: string) {
  return new NextRequest(`http://localhost:3000/api/app/negocios/${ID}/reivindicacao`, {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
      "content-type": "application/json",
      "x-bivaque-app": "bivaque-spa",
    },
    body,
  })
}

function clientes(visivel: boolean, permitido = true) {
  const usuario = {
    rpc: vi.fn().mockResolvedValue({ data: permitido, error: null }),
    from: vi.fn(),
  }
  const servidor = {
    rpc: vi.fn(async (nome: string) =>
      nome === "cold_start_claim_attempt"
        ? { data: true, error: null }
        : { data: null, error: null },
    ),
    from: vi.fn(),
  }
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: "10000000-0000-4000-8000-000000000002", appMetadata: {} },
    cliente: usuario,
    cabecalhos: {},
  } as never)
  service.mockReturnValue(servidor as never)
  return { usuario, servidor, visivel }
}

describe("pedido de reivindicação ou remoção", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
  })

  it("recusa sem sessão antes de acessar o banco", async () => {
    expect((await POST(pedido(), context)).status).toBe(401)
    expect(service).not.toHaveBeenCalled()
  })

  it("recusa origem indevida antes do privilégio", async () => {
    clientes(true)
    expect((await POST(pedido("assumir", "https://outro.example.invalid"), context)).status).toBe(
      403,
    )
    expect(service).not.toHaveBeenCalled()
  })

  it.each([
    ["ação desconhecida", JSON.stringify({ tipo: "apagar", contato: "pessoa@example.invalid" })],
    ["contato vazio", JSON.stringify({ tipo: "assumir", contato: "   " })],
    ["contato acima do limite", JSON.stringify({ tipo: "assumir", contato: "a".repeat(201) })],
    [
      "mensagem acima do limite",
      JSON.stringify({
        tipo: "assumir",
        contato: "pessoa@example.invalid",
        mensagem: "a".repeat(1001),
      }),
    ],
  ])("recusa corpo inválido antes do banco (%s)", async (_nome, body) => {
    clientes(true)
    expect((await POST(corpoCru(body), context)).status).toBe(400)
    expect(service).not.toHaveBeenCalled()
  })

  it("registra pedido visível após limite e veto e não ecoa o contato", async () => {
    const mock = clientes(true)
    const resposta = await POST(pedido("remover"), context)
    expect(resposta.status).toBe(202)
    expect(await resposta.json()).toEqual({ recebido: true })
    expect(mock.servidor.rpc).toHaveBeenCalledWith("submit_provider_claim_or_removal", {
      p_user_id: "10000000-0000-4000-8000-000000000002",
      p_provider_id: ID,
      p_action: "remove",
      p_requester_contact: "pessoa@example.invalid",
      p_note: "Contato para retorno",
    })
    expect(mock.servidor.rpc).toHaveBeenCalledWith("cold_start_claim_attempt", {
      p_key_hash: expect.stringMatching(/^[0-9a-f]{64}$/),
    })
    expect(mock.servidor.from).not.toHaveBeenCalled()
  })

  it("retorna a mesma resposta para ficha não visível", async () => {
    const mock = clientes(false)
    const resposta = await POST(pedido(), context)
    expect(resposta.status).toBe(202)
    expect(await resposta.json()).toEqual({ recebido: true })
    expect(mock.servidor.rpc).toHaveBeenCalledWith(
      "submit_provider_claim_or_removal",
      expect.objectContaining({ p_provider_id: ID }),
    )
  })

  it("delega o veto à RPC transacional sem revelar sua decisão", async () => {
    const mock = clientes(true, false)
    expect((await POST(pedido(), context)).status).toBe(202)
    expect(mock.servidor.from).not.toHaveBeenCalled()
  })

  it("retorna confirmacao necessaria somente para a recusa de nivel dois", async () => {
    const mock = clientes(true)
    mock.servidor.rpc.mockResolvedValueOnce({ data: true, error: null })
    mock.servidor.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "42501", message: "level_two_required" },
    })
    const resposta = await POST(pedido(), context)
    expect(resposta.status).toBe(403)
    expect(await resposta.json()).toEqual({
      erro: "nivel-dois-necessario",
      motivo: "Confirme com seu e-mail funcional ou um documento para usar esta parte.",
      caminhos: ["email-funcional", "documento"],
    })
  })

  it("nao confunde outra recusa de permissao com nivel dois", async () => {
    const mock = clientes(true)
    mock.servidor.rpc.mockResolvedValueOnce({ data: true, error: null })
    mock.servidor.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "42501", message: "outra recusa" },
    })
    expect((await POST(pedido(), context)).status).toBe(503)
  })

  it("fecha se o limitador falhar ou recusar", async () => {
    const mock = clientes(true)
    mock.servidor.rpc.mockResolvedValueOnce({ data: null, error: { message: "indisponível" } })
    expect((await POST(pedido(), context)).status).toBe(503)
    mock.servidor.rpc.mockResolvedValueOnce({ data: false, error: null })
    expect((await POST(pedido(), context)).status).toBe(429)
    expect(mock.servidor.rpc).not.toHaveBeenCalledWith(
      "submit_provider_claim_or_removal",
      expect.anything(),
    )
  })
})
