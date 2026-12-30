import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/supabase/server", () => ({ createServerClient: vi.fn() }))

import { GET } from "web/app/api/app/entry/opcoes/route"
import { PEDIDOS_COM_CONTAGEM } from "web/lib/providers/contagem-do-visitante"
import { createServerClient } from "web/lib/supabase/server"

const IP = "203.0.113.9"
const rpc = vi.fn()

function requisicao(busca = "cidade=1302603&pedido=comida", extras: Record<string, string> = {}) {
  return new NextRequest(`http://localhost:3000/api/app/entry/opcoes?${busca}`, {
    headers: { "x-bivaque-app": "bivaque-spa", "x-real-ip": IP, ...extras },
  })
}

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: 67, error: null })
  vi.mocked(createServerClient).mockReturnValue({ rpc } as never)
})
afterEach(() => vi.unstubAllEnvs())

describe("quantidade de negócios antes da conta", () => {
  it("devolve só o número, sem sessão", async () => {
    const resposta = await GET(requisicao())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ total: 67 })
    expect(resposta.headers.get("cache-control")).toBe("no-store")
  })

  it("o limitador recebe hash, nunca o IP", async () => {
    await GET(requisicao())
    const [nome, argumentos] = rpc.mock.calls[0] ?? []
    expect(nome).toBe("count_businesses_for_visitor")
    expect(argumentos).toMatchObject({ p_ibge_code: "1302603", p_need: "comida" })
    expect(argumentos.p_ip_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(argumentos)).not.toContain(IP)
  })

  it("aceita os atalhos do app e recusa texto livre, usado e cidade torta", async () => {
    // A mesma lista em apps/app/tests/entrada-opcoes.test.ts e em visitor-business-count.sql.
    expect([...PEDIDOS_COM_CONTAGEM].sort()).toEqual([
      "aparelho",
      "beleza",
      "comida",
      "conserto",
      "faxina",
      "festa",
      "frete",
    ])
    for (const busca of [
      "cidade=1302603&pedido=Bolos+da+Ana",
      "cidade=1302603&pedido=texto:chaveiro",
      "cidade=1302603&pedido=usado",
      "cidade=Manaus&pedido=comida",
      "pedido=comida",
      "",
    ])
      expect((await GET(requisicao(busca))).status, busca).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it("recusa outra origem e quem não é o app", async () => {
    const fora = requisicao(undefined, { origin: "https://evil.example.invalid" })
    expect((await GET(fora)).status).toBe(403)
    expect((await GET(requisicao(undefined, { "x-bivaque-app": "" }))).status).toBe(403)
    expect(rpc).not.toHaveBeenCalled()
  })

  it("limite atingido é 429; banco fora ou sem segredo é 503", async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    expect((await GET(requisicao())).status).toBe(429)
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } })
    const falha = await GET(requisicao())
    expect(falha.status).toBe(503)
    expect(JSON.stringify(await falha.json())).not.toContain("boom")
    rpc.mockClear()
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("BIVAQUE_LIMITER_PEPPER", "")
    expect((await GET(requisicao())).status).toBe(503)
    expect(rpc).not.toHaveBeenCalled()
  })
})
