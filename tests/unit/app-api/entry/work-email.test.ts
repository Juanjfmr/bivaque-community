import { NextRequest, NextResponse } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const rpc = vi.fn()
const state = vi.hoisted(() => ({ session: true, porta: "ok" }))
vi.mock("web/lib/app-api/rota-do-app", () => ({
  exigirSessao: async () =>
    state.session
      ? { ok: true, sessao: { via: "cookie", usuario: { id: "user-a" } } }
      : { ok: false, resposta: NextResponse.json({ erro: "sem-sessao" }, { status: 401 }) },
  conferirEscrita: () => state.porta,
  lerCorpoJson: async (request: Request) => ({ ok: true, corpo: await request.json() }),
  clienteDeServicoOuNulo: () => ({ rpc }),
  responder: (_request: Request, body: unknown, status: number, headers?: HeadersInit) =>
    NextResponse.json(body, { status, headers }),
  respostaIndisponivel: () => NextResponse.json({ erro: "indisponivel" }, { status: 503 }),
  opcoesDoApp: () => new NextResponse(null, { status: 204 }),
}))

import { POST as confirmar } from "web/app/api/app/entry/work-email/confirm/route"
import { POST } from "web/app/api/app/entry/work-email/route"

function request(body: unknown) {
  return new NextRequest("http://localhost/api/app/entry/work-email", {
    method: "POST",
    body: JSON.stringify(body),
  })
}
beforeEach(() => {
  vi.unstubAllEnvs()
  vi.stubEnv("RESEND_API_KEY", "test-key")
  vi.stubEnv("RESEND_FROM_EMAIL", "test@example.invalid")
  state.session = true
  state.porta = "ok"
  rpc.mockReset()
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }))
})
describe("rotas de email funcional", () => {
  it("responde igualmente para endereco livre e tomado", async () => {
    rpc.mockResolvedValueOnce({ data: [{ wait_seconds: 0, address_taken: false }], error: null })
    rpc.mockResolvedValueOnce({ data: [{ wait_seconds: 0, address_taken: true }], error: null })
    const a = await POST(request({ email: "a@fab.mil.br" }))
    const b = await POST(request({ email: "a@fab.mil.br" }))
    expect(a.status).toBe(200)
    expect(b.status).toBe(a.status)
    expect(await a.json()).toEqual(await b.json())
  })
  it("descarta codigo quando o provedor falha", async () => {
    rpc
      .mockResolvedValueOnce({ data: [{ wait_seconds: 0, address_taken: false }], error: null })
      .mockResolvedValueOnce({ error: null })
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("private provider body")))
    const response = await POST(request({ email: "a@fab.mil.br" }))
    expect(response.status).toBe(503)
    expect(rpc.mock.calls[1]?.[0]).toBe("work_email_discard")
  })
  it("retorna limite e Retry-After", async () => {
    rpc.mockResolvedValueOnce({ data: [{ wait_seconds: 37, address_taken: false }], error: null })
    const response = await POST(request({ email: "a@fab.mil.br" }))
    expect(response.status).toBe(429)
    expect(response.headers.get("retry-after")).toBe("37")
  })
  it("fecha em producao sem segredo", async () => {
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("BIVAQUE_LIMITER_PEPPER", "")
    expect((await POST(request({ email: "a@fab.mil.br" }))).status).toBe(503)
    expect(rpc).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })
  it("nao expoe erro do provedor nem registra dados", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    rpc
      .mockResolvedValueOnce({ data: [{ wait_seconds: 0, address_taken: false }], error: null })
      .mockResolvedValueOnce({ error: null })
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("a@fab.mil.br 123456")))
    const response = await POST(request({ email: "a@fab.mil.br" }))
    expect(JSON.stringify(await response.json())).not.toContain("a@fab.mil.br")
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
  it("usa resposta unica para codigo invalido", async () => {
    rpc.mockResolvedValueOnce({ data: "invalid", error: null })
    const response = await confirmar(request({ codigo: "123456" }))
    expect(response.status).toBe(400)
    expect((await response.json()).erro).toBe("codigo-invalido")
  })
  it("recusa sem sessao", async () => {
    state.session = false
    expect((await POST(request({ email: "a@fab.mil.br" }))).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each(["origem-recusada", "cabecalho-ausente"])("recusa %s", async (porta) => {
    state.porta = porta
    expect((await POST(request({ email: "a@fab.mil.br" }))).status).toBe(403)
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each(["family account", "not eligible", "already confirmed"])(
    "recusa %s com 409",
    async (message) => {
      rpc.mockResolvedValueOnce({ data: null, error: { code: "22023", message } })
      expect((await POST(request({ email: "a@fab.mil.br" }))).status).toBe(409)
      expect(fetch).not.toHaveBeenCalled()
    },
  )
  it.each(["123", "abcdef", 123456, null])(
    "formato invalido nao consulta banco: %s",
    async (codigo) => {
      expect((await confirmar(request({ codigo }))).status).toBe(400)
      expect(rpc).not.toHaveBeenCalled()
    },
  )
  it.each(["provedor", "banco"])("nao registra dados em falha do %s", async (falha) => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    )
    try {
      if (falha === "banco") {
        rpc.mockResolvedValueOnce({ data: null, error: { message: "a@fab.mil.br 123456" } })
      } else {
        rpc.mockResolvedValueOnce({
          data: [{ wait_seconds: 0, address_taken: false }],
          error: null,
        })
        rpc.mockResolvedValueOnce({ error: null })
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("a@fab.mil.br 123456")))
      }
      expect((await POST(request({ email: "a@fab.mil.br" }))).status).toBe(503)
      for (const spy of spies) expect(spy).not.toHaveBeenCalled()
    } finally {
      for (const spy of spies) spy.mockRestore()
    }
  })
})
