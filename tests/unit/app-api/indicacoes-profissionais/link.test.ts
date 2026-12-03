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
  phone_masked: "(92) 9****-0001",
  // O banco nunca devolve estes dois; a rota também não os repassaria.
  contact_phone: "+5592955550001",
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
    if (nome === "accept_professional_indication" || nome === "refuse_professional_indication")
      return o.erroDecisao
        ? { data: null, error: o.erroDecisao }
        : {
            data: o.decisao ?? (nome === "refuse_professional_indication" ? "refused" : "accepted"),
            error: null,
          }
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
const aceitar = JSON.stringify({ decisao: "aceitar", telefone: "(92) 95555-0001" })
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
  it("mostra o nome, a categoria, a cidade e o telefone MASCARADO, e nada mais", async () => {
    const resposta = await ler(req(), contexto())
    expect(resposta.status).toBe(200)
    const texto = await resposta.text()
    expect(JSON.parse(texto)).toEqual({
      indicacao: {
        nome: "Davi Marceneiro",
        categoria: "casa_e_reformas",
        categoriaNome: "Casa e reformas",
        cidade: "Manaus",
        telefoneMascarado: "(92) 9****-0001",
      },
    })
    expect(texto).not.toContain("92955550001")
    expect(texto).not.toContain("5555")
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

function comSessao(cliente: ReturnType<typeof publico>, via: "cookie" | "bearer" = "cookie") {
  resolver.mockResolvedValue({
    estado: "autenticada",
    via,
    usuario: { id: USER, email: "profissional@example.invalid", appMetadata: {} },
    cliente,
    cabecalhos: {},
  } as never)
}

describe("V1-004 — POST recusar: só apaga, vale sem sessão", () => {
  it("chama refuse_professional_indication pelo cliente público e responde 'recusada'", async () => {
    const mock = publico({ decisao: "refused" })
    estado.publico = mock
    const resposta = await decidir(req("POST", recusar), contexto())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ decisao: "recusada" })
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rpc).toHaveBeenCalledWith("refuse_professional_indication", { p_token: TOKEN })
  })

  it("não consulta a sessão: recusar é porta anônima explícita", async () => {
    await decidir(req("POST", recusar), contexto())
    expect(resolver).not.toHaveBeenCalled()
  })

  it("token que não vale responde o mesmo 404 do GET", async () => {
    const leitura = await ler(req("GET", undefined, headers, "abc"), contexto("abc"))
    estado.publico = publico({ decisao: "not_found" })
    const resposta = await decidir(req("POST", recusar), contexto())
    expect(resposta.status).toBe(404)
    expect(await resposta.json()).toEqual(await leitura.json())
  })

  it.each([
    { ...headers, origin: "https://fora.example.invalid" },
    { ...headers, "x-bivaque-app": "errado" },
    { "content-type": "application/json", origin: headers.origin },
    { "content-type": "application/json" },
  ])("sem a porta do app (origem e cabeçalho) é 403 antes do banco", async (cabecalhos) => {
    const mock = publico()
    estado.publico = mock
    expect((await decidir(req("POST", recusar, cabecalhos), contexto())).status).toBe(403)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("limite por IP estourado é 429 e falha fechado quando o limitador cai", async () => {
    const mock = publico()
    estado.publico = mock
    limitador({ data: false, error: null })
    expect((await decidir(req("POST", recusar), contexto())).status).toBe(429)
    limitador({ data: null, error: { code: "XX000" } })
    expect((await decidir(req("POST", recusar), contexto())).status).toBe(503)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("erro do banco é 503 sem vazar texto", async () => {
    estado.publico = publico({ erroDecisao: { code: "XX000", message: "segredo do Postgres" } })
    const resposta = await decidir(req("POST", recusar), contexto())
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo")
  })
})

describe("V1-004 — POST aceitar: exige sessão de outra conta", () => {
  it("sem sessão é 401 e nada chega ao banco, ao limitador nem ao cliente público", async () => {
    const mock = publico()
    estado.publico = mock
    const servico = limitador()
    const resposta = await decidir(req("POST", aceitar), contexto())
    expect(resposta.status).toBe(401)
    expect(mock.rpc).not.toHaveBeenCalled()
    expect(servico).not.toHaveBeenCalled()
  })

  it.each(["token-invalido", "conflito-de-credenciais", "sem-credencial"])(
    "sessão recusada (%s) é 401, sem queda para anônimo",
    async (motivo) => {
      const anon = publico()
      estado.publico = anon
      resolver.mockResolvedValue({
        estado: "recusada",
        sessao: { estado: "recusada", motivo },
      } as never)
      const resposta = await decidir(req("POST", aceitar), contexto())
      expect(resposta.status).toBe(401)
      expect(anon.rpc).not.toHaveBeenCalled()
    },
  )

  it("com sessão, aceita pelo cliente da SESSÃO e manda token e telefone confirmado", async () => {
    const sessao = publico({ decisao: "accepted" })
    const anon = publico()
    estado.publico = anon
    comSessao(sessao)
    const resposta = await decidir(req("POST", aceitar), contexto())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ decisao: "aceita" })
    expect(sessao.rpc).toHaveBeenCalledTimes(1)
    expect(sessao.rpc).toHaveBeenCalledWith("accept_professional_indication", {
      p_token: TOKEN,
      p_phone_confirmed: "(92) 95555-0001",
    })
    expect(anon.rpc).not.toHaveBeenCalled()
  })

  it("quem indicou (o banco responde not_found) recebe o MESMO 404 do GET: sem oráculo", async () => {
    const leitura = await ler(req("GET", undefined, headers, "abc"), contexto("abc"))
    comSessao(publico({ decisao: "not_found" }))
    const resposta = await decidir(req("POST", aceitar), contexto())
    expect(resposta.status).toBe(404)
    expect(await resposta.json()).toEqual(await leitura.json())
  })

  it("exige o telefone: ausente, curto ou longo demais é 400 sem chamar o banco", async () => {
    const sessao = publico()
    comSessao(sessao)
    for (const corpo of [
      JSON.stringify({ decisao: "aceitar" }),
      JSON.stringify({ decisao: "aceitar", telefone: "123" }),
      JSON.stringify({ decisao: "aceitar", telefone: "9".repeat(25) }),
      JSON.stringify({ decisao: "aceitar", telefone: 92955550001 }),
    ]) {
      const resposta = await decidir(req("POST", corpo), contexto())
      expect(resposta.status).toBe(400)
      expect((await resposta.json()).erro).toBe("telefone-invalido")
    }
    expect(sessao.rpc).not.toHaveBeenCalled()
  })

  it("telefone que o banco recusa (22023) é 400 telefone-invalido", async () => {
    comSessao(publico({ erroDecisao: { code: "22023", message: "segredo do Postgres" } }))
    const resposta = await decidir(req("POST", aceitar), contexto())
    expect(resposta.status).toBe(400)
    const texto = await resposta.text()
    expect(JSON.parse(texto).erro).toBe("telefone-invalido")
    expect(texto).not.toContain("segredo")
  })

  it("conta suspensa ou com exclusão pedida (42501) é 403 conta-sem-escrita, sem texto do banco", async () => {
    comSessao(publico({ erroDecisao: { code: "42501", message: "segredo do Postgres" } }))
    const resposta = await decidir(req("POST", aceitar), contexto())
    expect(resposta.status).toBe(403)
    const texto = await resposta.text()
    expect(JSON.parse(texto).erro).toBe("conta-sem-escrita")
    expect(texto).not.toContain("segredo")
  })

  it.each([
    { ...headers, origin: "https://fora.example.invalid" },
    { ...headers, "x-bivaque-app": "errado" },
    { "content-type": "application/json", origin: headers.origin },
  ])(
    "com sessão por cookie, sem a porta do app (CSRF) é 403 antes do banco",
    async (cabecalhos) => {
      const sessao = publico()
      comSessao(sessao)
      expect((await decidir(req("POST", aceitar, cabecalhos), contexto())).status).toBe(403)
      expect(sessao.rpc).not.toHaveBeenCalled()
    },
  )

  it("token malformado é 404 sem banco e sem limitador", async () => {
    const sessao = publico()
    comSessao(sessao)
    const servico = limitador()
    const resposta = await decidir(req("POST", aceitar, headers, "abc"), contexto("abc"))
    expect(resposta.status).toBe(404)
    expect(sessao.rpc).not.toHaveBeenCalled()
    expect(servico).not.toHaveBeenCalled()
  })

  it("limite por IP estourado é 429 e falha fechado quando o limitador cai", async () => {
    const sessao = publico()
    comSessao(sessao)
    limitador({ data: false, error: null })
    expect((await decidir(req("POST", aceitar), contexto())).status).toBe(429)
    limitador({ data: null, error: { code: "XX000" } })
    expect((await decidir(req("POST", aceitar), contexto())).status).toBe(503)
    expect(sessao.rpc).not.toHaveBeenCalled()
  })

  it("sessão indisponível é 503 e erro do banco é 503 sem vazar texto", async () => {
    resolver.mockResolvedValue({ estado: "indisponivel" } as never)
    expect((await decidir(req("POST", aceitar), contexto())).status).toBe(503)
    comSessao(publico({ erroDecisao: { code: "XX000", message: "segredo do Postgres" } }))
    const resposta = await decidir(req("POST", aceitar), contexto())
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo")
  })
})

describe("V1-004 — POST: corpo", () => {
  it.each([
    ["decisão desconhecida", JSON.stringify({ decisao: "talvez" })],
    ["sem decisão", JSON.stringify({})],
    ["corpo que não é JSON", "{ruim"],
    ["decisão como booleano", JSON.stringify({ decisao: true })],
  ])("%s é 400 sem decidir nada", async (_nome, corpo) => {
    const mock = publico()
    estado.publico = mock
    comSessao(mock)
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

  it("a função antiga decide_professional_indication nunca é chamada", async () => {
    const sessao = publico()
    const anon = publico()
    estado.publico = anon
    comSessao(sessao)
    await decidir(req("POST", aceitar), contexto())
    await decidir(req("POST", recusar), contexto())
    for (const mock of [sessao, anon])
      for (const [nome] of mock.rpc.mock.calls)
        expect(nome).not.toBe("decide_professional_indication")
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
