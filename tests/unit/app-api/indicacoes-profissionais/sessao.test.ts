import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// V1-004 — criar, listar e retirar a indicação. Cliente da SESSÃO; `service_role` proibido.
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => {
    throw new Error("service_role não é permitido nestas rotas")
  },
}))

import {
  OPTIONS as opcoesDaRetirada,
  DELETE as retirar,
} from "web/app/api/app/indicacoes-profissionais/minhas/[id]/route"
import {
  POST as criar,
  GET as listar,
  OPTIONS as opcoes,
} from "web/app/api/app/indicacoes-profissionais/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const BASE = "http://localhost:3000/api/app/indicacoes-profissionais"
const ID = "10000000-0000-4000-8000-000000000001"
const USER = "10000000-0000-4000-8000-000000000010"
const TOKEN = "ab".repeat(32)
const TELEFONE_FICTICIO = "(92) 99999-0001"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}
const contexto = { params: Promise.resolve({ id: ID }) }
const corpo = JSON.stringify({
  nome: "Joao Eletricista",
  telefone: TELEFONE_FICTICIO,
  categoria: "casa_e_reformas",
})

type Opcoes = {
  erro?: { code: string; message: string }
  podeEscrever?: boolean
  retirou?: boolean
  pendentes?: unknown[]
}

function cliente(o: Opcoes = {}) {
  const rpc = vi.fn(async (nome: string, _args?: unknown) => {
    if (nome === "can_account_write_content") return { data: o.podeEscrever ?? true, error: null }
    if (o.erro) return { data: null, error: o.erro }
    if (nome === "create_professional_indication")
      return { data: [{ id: ID, token: TOKEN }], error: null }
    if (nome === "list_my_professional_indications") return { data: o.pendentes ?? [], error: null }
    if (nome === "withdraw_professional_indication")
      return { data: o.retirou !== false, error: null }
    return { data: null, error: null }
  })
  // Nenhuma tabela é tocada: o pendente não tem grant, só RPC.
  const from = vi.fn(() => {
    throw new Error("as rotas da indicação usam só RPC")
  })
  return { client: { from, rpc } as never, from, rpc }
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

function req(caminho: string, metodo = "GET", body?: string, cabecalhos: HeadersInit = headers) {
  return new NextRequest(`${BASE}${caminho}`, {
    method: metodo,
    headers: cabecalhos,
    ...(body === undefined ? {} : { body }),
  })
}

beforeEach(() => vi.clearAllMocks())

describe("V1-004 — indicação: sessão e porta (CSRF/Origin)", () => {
  const rotas = [
    ["lista", () => listar(req(""))],
    ["criação", () => criar(req("", "POST", corpo))],
    ["retirada", () => retirar(req(`/minhas/${ID}`, "DELETE"), contexto)],
  ] as const

  it.each(rotas)("%s sem sessão é 401", async (_nome, chamar) => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await chamar()).status).toBe(401)
  })

  it.each(rotas)("%s com sessão indisponível é 503, não 500", async (_nome, chamar) => {
    resolver.mockResolvedValue({ estado: "indisponivel" } as never)
    expect((await chamar()).status).toBe(503)
  })

  it.each([opcoes, opcoesDaRetirada])("preflight aceita só a origem permitida", (preflight) => {
    expect(preflight(req("", "OPTIONS")).status).toBe(204)
    expect(
      preflight(
        req("", "OPTIONS", undefined, { ...headers, origin: "https://fora.example.invalid" }),
      ).status,
    ).toBe(403)
  })

  it.each([
    { ...headers, origin: "https://fora.example.invalid" },
    { ...headers, "x-bivaque-app": "errado" },
    { "content-type": "application/json", origin: headers.origin },
  ])("criar e retirar sem a porta correta são 403 antes do banco", async (cabecalhos) => {
    const mock = cliente()
    autenticar(mock)
    expect((await criar(req("", "POST", corpo, cabecalhos))).status).toBe(403)
    expect(
      (await retirar(req(`/minhas/${ID}`, "DELETE", undefined, cabecalhos), contexto)).status,
    ).toBe(403)
    expect(mock.rpc).not.toHaveBeenCalled()
  })
})

describe("V1-004 — criar a indicação", () => {
  it("manda só nome, telefone e categoria: cidade, quem indica e estado vêm do banco", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await criar(
      req(
        "",
        "POST",
        JSON.stringify({
          nome: " Joao Eletricista ",
          telefone: TELEFONE_FICTICIO,
          categoria: "casa_e_reformas",
          cidade: "outra-cidade",
          cidadeId: "00000000-0000-4000-8000-000000000002",
          usuario: "alguem-mais",
          estado: "accepted",
        }),
      ),
    )
    expect(resposta.status).toBe(201)
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rpc).toHaveBeenCalledWith("create_professional_indication", {
      p_name: "Joao Eletricista",
      p_phone: TELEFONE_FICTICIO,
      p_category: "casa_e_reformas",
    })
    expect(mock.from).not.toHaveBeenCalled()
  })

  it("devolve o caminho do link com o token uma vez, sem nome nem telefone", async () => {
    autenticar(cliente())
    const resposta = await criar(req("", "POST", corpo))
    const texto = await resposta.text()
    expect(resposta.headers.get("cache-control")).toBe("no-store")
    expect(JSON.parse(texto)).toEqual({
      indicacao: {
        id: ID,
        caminho: `/app/entrar?indicacao=${TOKEN}`,
        estado: "aguardando-confirmacao",
      },
    })
    expect(texto).not.toContain("Joao")
    expect(texto).not.toContain("99999")
  })

  it.each([
    ["nome curto", { nome: "J", telefone: TELEFONE_FICTICIO, categoria: "pets" }],
    ["nome longo", { nome: "x".repeat(81), telefone: TELEFONE_FICTICIO, categoria: "pets" }],
    ["telefone curto", { nome: "Joao", telefone: "123", categoria: "pets" }],
    ["telefone longo", { nome: "Joao", telefone: "9".repeat(25), categoria: "pets" }],
    ["categoria fora da lista", { nome: "Joao", telefone: TELEFONE_FICTICIO, categoria: "x" }],
    ["sem categoria", { nome: "Joao", telefone: TELEFONE_FICTICIO }],
    ["tipos errados", { nome: 1, telefone: 2, categoria: 3 }],
  ])("dado inválido (%s) é 400 antes do banco", async (_nome, dados) => {
    const mock = cliente()
    autenticar(mock)
    expect((await criar(req("", "POST", JSON.stringify(dados)))).status).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("exige JSON e corpo legível", async () => {
    const mock = cliente()
    autenticar(mock)
    expect(
      (await criar(req("", "POST", corpo, { ...headers, "content-type": "text/plain" }))).status,
    ).toBe(400)
    expect((await criar(req("", "POST", "{não é json"))).status).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("traduz o banco sem repassar a mensagem do Postgres", async () => {
    const casos = [
      [{ code: "22023", message: "invalid professional indication" }, 400, "dados-invalidos"],
      [{ code: "54000", message: "too many pending indications" }, 429, "limite"],
    ] as const
    for (const [erro, status, motivo] of casos) {
      autenticar(cliente({ erro }))
      const resposta = await criar(req("", "POST", corpo))
      expect(resposta.status).toBe(status)
      const texto = await resposta.text()
      expect(JSON.parse(texto).erro).toBe(motivo)
      expect(texto).not.toContain("pending indications")
    }
  })

  it("conta vetada (suspensa ou com exclusão pedida) é 403 conta-sem-escrita; sem cidade ativa é 403 sem-cidade", async () => {
    const erro = { code: "42501", message: "segredo do Postgres" }
    autenticar(cliente({ erro, podeEscrever: false }))
    const vetada = await criar(req("", "POST", corpo))
    expect(vetada.status).toBe(403)
    expect((await vetada.json()).erro).toBe("conta-sem-escrita")
    autenticar(cliente({ erro, podeEscrever: true }))
    const semCidade = await criar(req("", "POST", corpo))
    expect(semCidade.status).toBe(403)
    const texto = await semCidade.text()
    expect(JSON.parse(texto).erro).toBe("sem-cidade")
    expect(texto).not.toContain("segredo do Postgres")
  })

  it("erro inesperado do banco é 503 sem vazar o texto", async () => {
    autenticar(cliente({ erro: { code: "XX000", message: "segredo do Postgres" } }))
    const resposta = await criar(req("", "POST", corpo))
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo")
  })
})

describe("V1-004 — o que quem indicou enxerga", () => {
  it("só aguardando confirmação: id, categoria e estado, sem nome, telefone ou data", async () => {
    autenticar(
      cliente({
        pendentes: [
          // Mesmo que o banco devolvesse mais, a rota só repassa os três campos.
          {
            id: ID,
            category: "casa_e_reformas",
            status: "pending_consent",
            display_name: "Joao Eletricista",
            contact_phone: "92999990001",
            created_at: "2026-12-03T12:00:00Z",
          },
        ],
      }),
    )
    const resposta = await listar(req(""))
    expect(resposta.status).toBe(200)
    const texto = await resposta.text()
    const lido = JSON.parse(texto)
    expect(lido.pendentes).toEqual([
      {
        id: ID,
        categoria: "casa_e_reformas",
        categoriaNome: "Casa e reformas",
        estado: "aguardando-confirmacao",
      },
    ])
    expect(Object.keys(lido).sort()).toEqual(["categorias", "pendentes"])
    expect(lido.categorias).toContainEqual({ id: "casa_e_reformas", nome: "Casa e reformas" })
    for (const proibido of ["Joao", "92999990001", "created_at", "2026-12-03", "pending_consent"])
      expect(texto).not.toContain(proibido)
  })

  it("falha de leitura é 503, nunca uma lista vazia", async () => {
    autenticar(cliente({ erro: { code: "XX000", message: "x" } }))
    expect((await listar(req(""))).status).toBe(503)
  })
})

describe("V1-004 — retirar a própria pendência", () => {
  it("retira pela RPC da sessão", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await retirar(req(`/minhas/${ID}`, "DELETE"), contexto)
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ retirada: ID })
    expect(mock.rpc).toHaveBeenCalledWith("withdraw_professional_indication", { p_id: ID })
  })

  it("indicação de outra pessoa, inexistente, aceita ou expirada é 404, igual", async () => {
    autenticar(cliente({ retirou: false }))
    const resposta = await retirar(req(`/minhas/${ID}`, "DELETE"), contexto)
    expect(resposta.status).toBe(404)
    expect((await resposta.json()).erro).toBe("indicacao-nao-encontrada")
  })

  it("id inválido é 404 sem banco", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await retirar(req("/minhas/x", "DELETE"), {
      params: Promise.resolve({ id: "x" }),
    })
    expect(resposta.status).toBe(404)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("erro do banco é 503", async () => {
    autenticar(cliente({ erro: { code: "XX000", message: "x" } }))
    expect((await retirar(req(`/minhas/${ID}`, "DELETE"), contexto)).status).toBe(503)
  })
})
