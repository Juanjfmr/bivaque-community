import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// V1-004 — "É seu negócio? Assumir ou remover". Pedido gravado pela RPC da SESSÃO; `service_role`
// só para o limitador por IP (que falha fechado). A resposta é a mesma 202 com ou sem dono.
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
const estado = vi.hoisted(() => ({ servico: null as unknown }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => {
    if (estado.servico === null) throw new Error("sem cliente de serviço")
    return estado.servico
  },
}))

import { POST as assumir, OPTIONS as opcoes } from "web/app/api/app/negocios/[id]/assumir/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const BASE = "http://localhost:3000/api/app/negocios"
const COM_DONO = "10000000-0000-4000-8000-000000000001"
const SEM_DONO = "10000000-0000-4000-8000-000000000002"
const USER = "10000000-0000-4000-8000-000000000010"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}
const contexto = (id: string) => ({ params: Promise.resolve({ id }) })
const corpo = JSON.stringify({
  tipo: "assumir",
  contato: "92 90000-0001",
  mensagem: "Sou a dona do negócio.",
})

function cliente(erro: { code: string; message: string } | null = null) {
  const rpc = vi.fn(async (_nome: string, _args?: unknown) => ({ data: null, error: erro }))
  const from = vi.fn(() => {
    throw new Error("o pedido usa só RPC")
  })
  return { client: { rpc, from } as never, rpc, from }
}

function autenticar(mock: ReturnType<typeof cliente>) {
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: USER, email: "membro@example.invalid", appMetadata: {} },
    cliente: mock.client,
    cabecalhos: {},
  } as never)
}

function limitador(resposta: { data: unknown; error: unknown } = { data: true, error: null }) {
  const rpc = vi.fn(async () => resposta)
  estado.servico = { rpc }
  return rpc
}

function req(id: string, metodo = "POST", body = corpo, cabecalhos: HeadersInit = headers) {
  return new NextRequest(`${BASE}/${id}/assumir`, { method: metodo, headers: cabecalhos, body })
}

beforeEach(() => {
  vi.clearAllMocks()
  estado.servico = null
  limitador()
})
afterEach(() => vi.unstubAllEnvs())

describe("V1-004 — assumir ou remover: sessão e porta", () => {
  it("sem sessão é 401, com sessão indisponível é 503", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await assumir(req(COM_DONO), contexto(COM_DONO))).status).toBe(401)
    resolver.mockResolvedValue({ estado: "indisponivel" } as never)
    expect((await assumir(req(COM_DONO), contexto(COM_DONO))).status).toBe(503)
  })

  it.each([
    { ...headers, origin: "https://fora.example.invalid" },
    { ...headers, "x-bivaque-app": "errado" },
    { "content-type": "application/json", origin: headers.origin },
  ])("sem a porta correta é 403 antes do banco e do limitador", async (cabecalhos) => {
    const mock = cliente()
    autenticar(mock)
    const servico = limitador()
    expect(
      (await assumir(req(COM_DONO, "POST", corpo, cabecalhos), contexto(COM_DONO))).status,
    ).toBe(403)
    expect(mock.rpc).not.toHaveBeenCalled()
    expect(servico).not.toHaveBeenCalled()
  })

  it("preflight aceita só a origem permitida", () => {
    const preflight = (origin: string) =>
      opcoes(
        new NextRequest(`${BASE}/${COM_DONO}/assumir`, {
          method: "OPTIONS",
          headers: { origin },
        }),
      )
    expect(preflight("http://localhost:3000").status).toBe(204)
    expect(preflight("https://fora.example.invalid").status).toBe(403)
  })
})

describe("V1-004 — assumir ou remover: o pedido", () => {
  it("grava pela RPC da sessão: só a ficha, o tipo, o contato e a mensagem", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await assumir(
      req(
        COM_DONO,
        "POST",
        JSON.stringify({
          tipo: "remover",
          contato: " 92 90000-0001 ",
          mensagem: " Quero fechar. ",
          usuario: "alguem-mais",
          dono: true,
        }),
      ),
      contexto(COM_DONO),
    )
    expect(resposta.status).toBe(202)
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rpc).toHaveBeenCalledWith("request_business_claim", {
      p_business_id: COM_DONO,
      p_kind: "remove",
      p_contact: "92 90000-0001",
      p_message: "Quero fechar.",
    })
    expect(mock.from).not.toHaveBeenCalled()
  })

  it("contato e mensagem são opcionais", async () => {
    const mock = cliente()
    autenticar(mock)
    await assumir(req(SEM_DONO, "POST", JSON.stringify({ tipo: "assumir" })), contexto(SEM_DONO))
    expect(mock.rpc).toHaveBeenCalledWith("request_business_claim", {
      p_business_id: SEM_DONO,
      p_kind: "claim",
    })
  })

  it("a resposta é idêntica com e sem dono: o pedido não revela quem é dono", async () => {
    autenticar(cliente())
    const comDono = await assumir(req(COM_DONO), contexto(COM_DONO))
    const semDono = await assumir(req(SEM_DONO), contexto(SEM_DONO))
    expect(comDono.status).toBe(202)
    expect(semDono.status).toBe(202)
    expect(await comDono.text()).toBe(await semDono.text())
  })

  it("ficha que não existe ou que a pessoa não vê também é 202 (a RPC descarta em silêncio)", async () => {
    autenticar(cliente())
    const inexistente = "10000000-0000-4000-8000-0000000000ff"
    const resposta = await assumir(req(inexistente), contexto(inexistente))
    expect(resposta.status).toBe(202)
    expect(await resposta.json()).toMatchObject({ recebido: true })
  })

  it.each([
    ["tipo desconhecido", JSON.stringify({ tipo: "bloquear" })],
    ["sem tipo", JSON.stringify({})],
    ["contato curto", JSON.stringify({ tipo: "assumir", contato: "ab" })],
    ["contato longo", JSON.stringify({ tipo: "assumir", contato: "x".repeat(121) })],
    ["mensagem longa", JSON.stringify({ tipo: "assumir", mensagem: "x".repeat(501) })],
    ["corpo que não é JSON", "{ruim"],
  ])("%s é 400 antes do banco", async (_nome, dados) => {
    const mock = cliente()
    autenticar(mock)
    expect((await assumir(req(COM_DONO, "POST", dados), contexto(COM_DONO))).status).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("id que não é UUID é 400 e texto que não é JSON também", async () => {
    const mock = cliente()
    autenticar(mock)
    expect((await assumir(req("x"), contexto("x"))).status).toBe(400)
    expect(
      (
        await assumir(
          req(COM_DONO, "POST", corpo, { ...headers, "content-type": "text/plain" }),
          contexto(COM_DONO),
        )
      ).status,
    ).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
  })
})

describe("V1-004 — assumir ou remover: limite por IP e teto", () => {
  it("limite por IP estourado é 429 antes de gravar", async () => {
    const mock = cliente()
    autenticar(mock)
    limitador({ data: false, error: null })
    const resposta = await assumir(req(COM_DONO), contexto(COM_DONO))
    expect(resposta.status).toBe(429)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("o limitador falha fechado: banco fora, sem cliente de serviço ou sem segredo em produção", async () => {
    const mock = cliente()
    autenticar(mock)
    limitador({ data: null, error: { code: "XX000" } })
    expect((await assumir(req(COM_DONO), contexto(COM_DONO))).status).toBe(503)
    estado.servico = null
    expect((await assumir(req(COM_DONO), contexto(COM_DONO))).status).toBe(503)
    limitador()
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("BIVAQUE_LIMITER_PEPPER", "")
    expect((await assumir(req(COM_DONO), contexto(COM_DONO))).status).toBe(503)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("o limitador usa o escopo assumir e o HMAC do IP", async () => {
    autenticar(cliente())
    const servico = limitador()
    await assumir(
      new NextRequest(`${BASE}/${COM_DONO}/assumir`, {
        method: "POST",
        headers: { ...headers, "x-real-ip": "203.0.113.9" },
        body: corpo,
      }),
      contexto(COM_DONO),
    )
    const [nome, args] = servico.mock.calls[0] as unknown as [string, Record<string, unknown>]
    expect(nome).toBe("indicacao_limite_ip")
    expect(args["p_scope"]).toBe("assumir")
    expect(args["p_key_hash"]).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(args)).not.toContain("203.0.113.9")
  })

  it("teto de pedidos abertos é 429, veto da conta é 403, nenhum com texto do Postgres", async () => {
    autenticar(cliente({ code: "54000", message: "too many open business requests" }))
    const teto = await assumir(req(COM_DONO), contexto(COM_DONO))
    expect(teto.status).toBe(429)
    expect(await teto.text()).not.toContain("open business requests")
    autenticar(cliente({ code: "42501", message: "account cannot write content" }))
    const veto = await assumir(req(COM_DONO), contexto(COM_DONO))
    expect(veto.status).toBe(403)
    expect(await veto.text()).not.toContain("cannot write")
  })

  it("erro inesperado do banco é 503", async () => {
    autenticar(cliente({ code: "XX000", message: "segredo do Postgres" }))
    const resposta = await assumir(req(COM_DONO), contexto(COM_DONO))
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo")
  })

  it("nenhum código de erro de dono, duplicidade ou chave estrangeira ganha resposta própria", async () => {
    // Se a RPC um dia sinalizasse "já tem dono" (P0001), duplicidade (23505) ou ficha ausente
    // (23503), a rota não pode transformar isso em resposta distinta: é o mesmo 503 genérico.
    const corpos = new Set<string>()
    for (const code of ["P0001", "23505", "23503", "no_data_found"]) {
      autenticar(cliente({ code, message: "business has an owner" }))
      const resposta = await assumir(req(COM_DONO), contexto(COM_DONO))
      expect(resposta.status).toBe(503)
      const texto = await resposta.text()
      expect(texto).not.toContain("owner")
      expect(texto).not.toContain("dono")
      corpos.add(texto)
    }
    expect(corpos.size).toBe(1)
  })
})
