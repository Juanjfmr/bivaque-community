import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// V1-004 — o link público da indicação. O GET é só leitura; só o POST decide. O limitador por IP
// é o único uso de `service_role` (a ponte `indicacao_limite_ip`), e falha fechado.
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
const estado = vi.hoisted(() => ({
  publico: null as unknown,
  servico: null as unknown,
}))
vi.mock("@supabase/supabase-js", () => ({ createClient: () => estado.publico }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => {
    if (estado.servico === null) throw new Error("sem cliente de serviço")
    return estado.servico
  },
}))

import {
  POST as decidir,
  GET as ler,
  OPTIONS as opcoes,
} from "web/app/api/app/indicacoes-profissionais/[token]/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const TOKEN = "cd".repeat(32)
const USER = "10000000-0000-4000-8000-000000000010"
const BASE = "http://localhost:3000/api/app/indicacoes-profissionais"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}
const contexto = (token = TOKEN) => ({ params: Promise.resolve({ token }) })
const previa = {
  display_name: "Davi Marceneiro",
  category: "casa_e_reformas",
  city_name: "Manaus",
  // O banco nunca devolve estes dois; a rota também não os repassaria.
  contact_phone: "92955550001",
  indicated_by_user_id: USER,
}

type Opcoes = {
  linhas?: unknown[]
  decisao?: string
  erroDecisao?: { code: string; message: string }
  erroLeitura?: boolean
}

function publico(o: Opcoes = {}) {
  const rpc = vi.fn(async (nome: string, _args?: unknown) => {
    if (nome === "read_professional_indication")
      return o.erroLeitura
        ? { data: null, error: { code: "XX000", message: "segredo do Postgres" } }
        : { data: o.linhas ?? [previa], error: null }
    if (nome === "decide_professional_indication")
      return o.erroDecisao
        ? { data: null, error: o.erroDecisao }
        : { data: o.decisao ?? "accepted", error: null }
    return { data: null, error: null }
  })
  return { rpc, from: vi.fn() }
}

function limitador(resposta: { data: unknown; error: unknown } = { data: true, error: null }) {
  const rpc = vi.fn(async () => resposta)
  estado.servico = { rpc }
  return rpc
}

function req(metodo = "GET", body?: string, cabecalhos: HeadersInit = headers, token = TOKEN) {
  return new NextRequest(`${BASE}/${token}`, {
    method: metodo,
    headers: cabecalhos,
    ...(body === undefined ? {} : { body }),
  })
}
const aceitar = JSON.stringify({ decisao: "aceitar" })
const recusar = JSON.stringify({ decisao: "recusar" })

function anonimo() {
  resolver.mockResolvedValue({
    estado: "recusada",
    sessao: { estado: "recusada", motivo: "sem-credencial" },
  } as never)
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "chave-anonima")
  estado.publico = publico()
  estado.servico = null
  anonimo()
  limitador()
})
afterEach(() => vi.unstubAllEnvs())

describe("V1-004 — GET do link: prévia sem decidir", () => {
  it("mostra ao profissional o próprio nome, a categoria e a cidade, e nada mais", async () => {
    const resposta = await ler(req(), contexto())
    expect(resposta.status).toBe(200)
    const texto = await resposta.text()
    expect(JSON.parse(texto)).toEqual({
      indicacao: {
        nome: "Davi Marceneiro",
        categoria: "casa_e_reformas",
        categoriaNome: "Casa e reformas",
        cidade: "Manaus",
      },
    })
    expect(texto).not.toContain("92955550001")
    expect(texto).not.toContain(USER)
    expect(resposta.headers.get("cache-control")).toBe("no-store")
  })

  it("GET três vezes seguidas só lê: nenhuma chamada decide ou escreve", async () => {
    const mock = publico()
    estado.publico = mock
    for (let i = 0; i < 3; i++) expect((await ler(req(), contexto())).status).toBe(200)
    expect(mock.rpc).toHaveBeenCalledTimes(3)
    for (const [nome, args] of mock.rpc.mock.calls) {
      expect(nome).toBe("read_professional_indication")
      expect(args).toEqual({ p_token: TOKEN })
    }
    expect(mock.from).not.toHaveBeenCalled()
  })

  it("não exige sessão e não a consulta", async () => {
    await ler(req(), contexto())
    expect(resolver).not.toHaveBeenCalled()
  })

  it("token malformado, desconhecido e expirado respondem o mesmo 404", async () => {
    const malformado = await ler(req("GET", undefined, headers, "abc"), contexto("abc"))
    estado.publico = publico({ linhas: [] })
    const desconhecidoOuExpirado = await ler(req(), contexto())
    expect(malformado.status).toBe(404)
    expect(desconhecidoOuExpirado.status).toBe(404)
    expect(await malformado.json()).toEqual(await desconhecidoOuExpirado.json())
  })

  it("token malformado nem chega ao banco nem ao limitador", async () => {
    const mock = publico()
    estado.publico = mock
    const servico = limitador()
    await ler(req("GET", undefined, headers, "x".repeat(64)), contexto("x".repeat(64)))
    expect(mock.rpc).not.toHaveBeenCalled()
    expect(servico).not.toHaveBeenCalled()
  })

  it("limite por IP estourado é 429 antes do banco", async () => {
    const mock = publico()
    estado.publico = mock
    limitador({ data: false, error: null })
    expect((await ler(req(), contexto())).status).toBe(429)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("o limitador falha fechado: banco fora, resposta inválida, sem cliente de serviço ou sem segredo", async () => {
    const mock = publico()
    estado.publico = mock
    limitador({ data: null, error: { code: "XX000" } })
    expect((await ler(req(), contexto())).status).toBe(503)
    limitador({ data: "sim", error: null })
    expect((await ler(req(), contexto())).status).toBe(503)
    estado.servico = null
    expect((await ler(req(), contexto())).status).toBe(503)
    limitador()
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("BIVAQUE_LIMITER_PEPPER", "")
    expect((await ler(req(), contexto())).status).toBe(503)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("chama o limitador por escopo e por HMAC do IP, nunca o IP em claro", async () => {
    const servico = limitador()
    const pedido = new NextRequest(`${BASE}/${TOKEN}`, {
      headers: { ...headers, "x-real-ip": "203.0.113.9" },
    })
    await ler(pedido, contexto())
    expect(servico).toHaveBeenCalledTimes(1)
    const [nome, args] = servico.mock.calls[0] as unknown as [string, Record<string, unknown>]
    expect(nome).toBe("indicacao_limite_ip")
    expect(args["p_scope"]).toBe("link")
    expect(args["p_key_hash"]).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(args)).not.toContain("203.0.113.9")
  })

  it("falha de leitura do banco é 503, nunca 404 (não vira 'link inexistente')", async () => {
    estado.publico = publico({ erroLeitura: true })
    const resposta = await ler(req(), contexto())
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo")
  })
})

describe("V1-004 — POST do link: só ele decide", () => {
  it("aceitar chama a RPC com o cliente público e responde 'aceita'", async () => {
    const mock = publico({ decisao: "accepted" })
    estado.publico = mock
    const resposta = await decidir(req("POST", aceitar), contexto())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ decisao: "aceita" })
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rpc).toHaveBeenCalledWith("decide_professional_indication", {
      p_token: TOKEN,
      p_accept: true,
    })
  })

  it("recusar chama a RPC com p_accept falso e responde 'recusada'", async () => {
    const mock = publico({ decisao: "refused" })
    estado.publico = mock
    const resposta = await decidir(req("POST", recusar), contexto())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ decisao: "recusada" })
    expect(mock.rpc).toHaveBeenCalledWith("decide_professional_indication", {
      p_token: TOKEN,
      p_accept: false,
    })
  })

  it("com sessão, decide pelo cliente da sessão: o banco sabe quem decide", async () => {
    const sessao = publico({ decisao: "accepted" })
    const anon = publico()
    estado.publico = anon
    resolver.mockResolvedValue({
      estado: "autenticada",
      via: "cookie",
      usuario: { id: USER, email: "membro@example.invalid", appMetadata: {} },
      cliente: sessao,
      cabecalhos: {},
    } as never)
    expect((await decidir(req("POST", aceitar), contexto())).status).toBe(200)
    expect(sessao.rpc).toHaveBeenCalledTimes(1)
    expect(anon.rpc).not.toHaveBeenCalled()
  })

  it("quem indicou, com sessão, recebe 403 e nenhuma decisão fica", async () => {
    resolver.mockResolvedValue({
      estado: "autenticada",
      via: "cookie",
      usuario: { id: USER, email: "membro@example.invalid", appMetadata: {} },
      cliente: publico({ erroDecisao: { code: "42501", message: "segredo do Postgres" } }),
      cabecalhos: {},
    } as never)
    const resposta = await decidir(req("POST", aceitar), contexto())
    expect(resposta.status).toBe(403)
    const texto = await resposta.text()
    expect(JSON.parse(texto).erro).toBe("propria-indicacao")
    expect(texto).not.toContain("segredo")
  })

  it("token que não vale (não encontrado, expirado, já decidido) é o mesmo 404 do GET", async () => {
    const leitura = await ler(req("GET", undefined, headers, "abc"), contexto("abc"))
    estado.publico = publico({ decisao: "not_found" })
    const decisao = await decidir(req("POST", aceitar), contexto())
    expect(decisao.status).toBe(404)
    expect(await decisao.json()).toEqual(await leitura.json())
  })

  it("token malformado é 404 sem banco e sem limitador", async () => {
    const mock = publico()
    estado.publico = mock
    const servico = limitador()
    const resposta = await decidir(req("POST", aceitar, headers, "abc"), contexto("abc"))
    expect(resposta.status).toBe(404)
    expect(mock.rpc).not.toHaveBeenCalled()
    expect(servico).not.toHaveBeenCalled()
  })

  it.each([
    { ...headers, origin: "https://fora.example.invalid" },
    { ...headers, "x-bivaque-app": "errado" },
    { "content-type": "application/json", origin: headers.origin },
    { "content-type": "application/json" },
  ])("sem a porta do app (origem e cabeçalho) é 403 antes do banco", async (cabecalhos) => {
    const mock = publico()
    estado.publico = mock
    const resposta = await decidir(req("POST", aceitar, cabecalhos), contexto())
    // Cliente nativo sem origem passa pela origem, mas o cabeçalho do app continua obrigatório.
    expect(resposta.status).toBe(403)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it.each([
    ["decisão desconhecida", JSON.stringify({ decisao: "talvez" })],
    ["sem decisão", JSON.stringify({})],
    ["corpo que não é JSON", "{ruim"],
    ["decisão como booleano", JSON.stringify({ decisao: true })],
  ])("%s é 400 sem decidir nada", async (_nome, corpo) => {
    const mock = publico()
    estado.publico = mock
    expect((await decidir(req("POST", corpo), contexto())).status).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("exige JSON", async () => {
    const mock = publico()
    estado.publico = mock
    const resposta = await decidir(
      req("POST", aceitar, { ...headers, "content-type": "text/plain" }),
      contexto(),
    )
    expect(resposta.status).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("limite por IP estourado é 429 e falha fechado quando o limitador cai", async () => {
    const mock = publico()
    estado.publico = mock
    limitador({ data: false, error: null })
    expect((await decidir(req("POST", aceitar), contexto())).status).toBe(429)
    limitador({ data: null, error: { code: "XX000" } })
    expect((await decidir(req("POST", aceitar), contexto())).status).toBe(503)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("sessão indisponível é 503 e erro do banco é 503 sem vazar texto", async () => {
    resolver.mockResolvedValue({ estado: "indisponivel" } as never)
    expect((await decidir(req("POST", aceitar), contexto())).status).toBe(503)
    anonimo()
    estado.publico = publico({ erroDecisao: { code: "XX000", message: "segredo do Postgres" } })
    const resposta = await decidir(req("POST", aceitar), contexto())
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo")
  })
})

describe("V1-004 — preflight", () => {
  it("aceita só a origem permitida", () => {
    expect(opcoes(req("OPTIONS")).status).toBe(204)
    expect(
      opcoes(req("OPTIONS", undefined, { ...headers, origin: "https://fora.example.invalid" }))
        .status,
    ).toBe(403)
  })
})
