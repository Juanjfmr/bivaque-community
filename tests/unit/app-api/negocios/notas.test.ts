import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// V1-003 — notas datadas da vizinhança. Cliente da SESSÃO sob RLS; `service_role` proibido.
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => {
    throw new Error("service_role não é permitido nestas rotas")
  },
}))

import {
  DELETE as apagar,
  OPTIONS as opcoesDaNota,
} from "web/app/api/app/negocios/[id]/notas/[notaId]/route"
import {
  GET as ler,
  OPTIONS as opcoesDasNotas,
  POST as publicar,
} from "web/app/api/app/negocios/[id]/notas/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const BASE = "http://localhost:3000/api/app"
const ID = "10000000-0000-4000-8000-000000000001"
const NOTA = "10000000-0000-4000-8000-000000000002"
const USER = "10000000-0000-4000-8000-000000000010"
const AUTOR = "10000000-0000-4000-8000-000000000099"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}
const contexto = { params: Promise.resolve({ id: ID }) }
const contextoDaNota = { params: Promise.resolve({ id: ID, notaId: NOTA }) }

type Opcoes = {
  linhas?: unknown[]
  erroRpc?: boolean
  erroInsert?: { code: string; message: string }
  erroDelete?: boolean
  apagou?: boolean
  podeEscrever?: boolean
}

function cliente(opcoes: Opcoes = {}) {
  const gravacoes: { metodo: string; valores?: unknown; filtros: [string, unknown][] }[] = []
  const rpc = vi.fn(async (nome: string, _args?: unknown) => {
    if (nome === "can_account_write_content")
      return { data: opcoes.podeEscrever ?? true, error: null }
    if (opcoes.erroRpc)
      return { data: null, error: { code: "XX000", message: "segredo do Postgres" } }
    return { data: opcoes.linhas ?? [], error: null }
  })
  const from = vi.fn((tabela: string) => {
    if (tabela !== "provider_neighbor_notes") throw new Error(`Tabela inesperada: ${tabela}`)
    const atual: { metodo: string; valores?: unknown; filtros: [string, unknown][] } = {
      metodo: "",
      filtros: [],
    }
    const consulta: Record<string, unknown> = {}
    consulta["insert"] = (valores: unknown) => {
      Object.assign(atual, { metodo: "insert", valores })
      gravacoes.push(atual)
      return consulta
    }
    consulta["delete"] = () => {
      Object.assign(atual, { metodo: "delete" })
      gravacoes.push(atual)
      return consulta
    }
    consulta["select"] = () => consulta
    consulta["eq"] = (coluna: string, valor: unknown) => {
      atual.filtros.push([coluna, valor])
      return consulta
    }
    consulta["single"] = async () =>
      opcoes.erroInsert
        ? { data: null, error: opcoes.erroInsert }
        : {
            data: { id: NOTA, body: "Entrega rápida.", created_at: "2026-11-30T12:00:00Z" },
            error: null,
          }
    consulta["maybeSingle"] = async () =>
      opcoes.erroDelete
        ? { data: null, error: { code: "XX000", message: "segredo do Postgres" } }
        : { data: opcoes.apagou === false ? null : { id: NOTA }, error: null }
    return consulta
  })
  return { client: { from, rpc } as never, from, rpc, gravacoes }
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
  return new NextRequest(`${BASE}/${caminho}`, {
    method: metodo,
    headers: cabecalhos,
    ...(body === undefined ? {} : { body }),
  })
}
const texto = JSON.stringify({ texto: "Entrega rápida." })
const linha = (n: number, minha = false) => ({
  id: `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  body: `Nota ${n}`,
  created_at: `2026-11-${String(30 - n).padStart(2, "0")}T12:00:00Z`,
  is_mine: minha,
})

beforeEach(() => vi.clearAllMocks())

describe("V1-003 — notas: sessão e porta", () => {
  const rotas = [
    ["leitura", () => ler(req(`negocios/${ID}/notas`), contexto)],
    ["escrita", () => publicar(req(`negocios/${ID}/notas`, "POST", texto), contexto)],
    ["remoção", () => apagar(req(`negocios/${ID}/notas/${NOTA}`, "DELETE"), contextoDaNota)],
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

  it.each([opcoesDasNotas, opcoesDaNota])("preflight aceita só a origem permitida", (opcoes) => {
    expect(opcoes(req("x", "OPTIONS")).status).toBe(204)
    expect(
      opcoes(req("x", "OPTIONS", undefined, { ...headers, origin: "https://fora.example.invalid" }))
        .status,
    ).toBe(403)
  })

  it.each([
    { ...headers, origin: "https://fora.example.invalid" },
    { ...headers, "x-bivaque-app": "errado" },
    { "content-type": "application/json", origin: headers.origin },
  ])("escrita e remoção sem a porta correta são 403 antes do banco", async (cabecalhos) => {
    const mock = cliente()
    autenticar(mock)
    expect(
      (await publicar(req(`negocios/${ID}/notas`, "POST", texto, cabecalhos), contexto)).status,
    ).toBe(403)
    expect(
      (
        await apagar(
          req(`negocios/${ID}/notas/${NOTA}`, "DELETE", undefined, cabecalhos),
          contextoDaNota,
        )
      ).status,
    ).toBe(403)
    expect(mock.from).not.toHaveBeenCalled()
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("id fora do formato é 404 sem tocar o banco", async () => {
    const mock = cliente()
    autenticar(mock)
    const ruim = { params: Promise.resolve({ id: "nao-e-uuid" }) }
    expect((await ler(req("negocios/x/notas"), ruim)).status).toBe(404)
    expect((await publicar(req("negocios/x/notas", "POST", texto), ruim)).status).toBe(404)
    expect(mock.from).not.toHaveBeenCalled()
    expect(mock.rpc).not.toHaveBeenCalled()
  })
})

describe("V1-003 — notas: leitura", () => {
  it("lê pela RPC da sessão e nunca devolve o autor", async () => {
    const mock = cliente({
      linhas: [
        { ...linha(1, true), author_user_id: AUTOR, autor: "Fulano", display_name: "Fulano" },
        linha(2),
      ],
    })
    autenticar(mock)
    const resposta = await ler(req(`negocios/${ID}/notas`), contexto)
    expect(resposta.status).toBe(200)
    expect(mock.rpc).toHaveBeenCalledWith("list_provider_neighbor_notes", {
      p_provider_id: ID,
      p_limit: 21,
    })
    const dados = await resposta.json()
    expect(dados.notas).toEqual([
      { id: linha(1).id, texto: "Nota 1", criadaEm: linha(1).created_at, minha: true },
      { id: linha(2).id, texto: "Nota 2", criadaEm: linha(2).created_at, minha: false },
    ])
    expect(dados.proximo).toBeNull()
    expect(JSON.stringify(dados)).not.toMatch(new RegExp(`${AUTOR}|author|Fulano|autor`))
  })

  it("pagina com cursor de data: a 21ª linha só indica que há mais", async () => {
    const mock = cliente({ linhas: Array.from({ length: 21 }, (_, i) => linha(i + 1)) })
    autenticar(mock)
    const dados = await (await ler(req(`negocios/${ID}/notas`), contexto)).json()
    expect(dados.notas).toHaveLength(20)
    expect(dados.proximo).toBe(linha(20).created_at)
    await ler(
      req(`negocios/${ID}/notas?depois=${encodeURIComponent(linha(20).created_at)}`),
      contexto,
    )
    expect(mock.rpc).toHaveBeenLastCalledWith("list_provider_neighbor_notes", {
      p_provider_id: ID,
      p_limit: 21,
      p_before: linha(20).created_at,
    })
  })

  it("cursor inválido é 400", async () => {
    const mock = cliente()
    autenticar(mock)
    expect((await ler(req(`negocios/${ID}/notas?depois=ontem`), contexto)).status).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("sem notas é uma lista vazia válida", async () => {
    autenticar(cliente({ linhas: [] }))
    const resposta = await ler(req(`negocios/${ID}/notas`), contexto)
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).notas).toEqual([])
  })

  it("falha do banco é 503 sem eco, nunca lista vazia", async () => {
    autenticar(cliente({ erroRpc: true }))
    const resposta = await ler(req(`negocios/${ID}/notas`), contexto)
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo")
  })
})

describe("V1-003 — notas: escrita", () => {
  it("grava só o texto e a ficha: sem cidade, sem autor, mesmo que o corpo mande", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await publicar(
      req(
        `negocios/${ID}/notas`,
        "POST",
        JSON.stringify({
          texto: "  Entrega rápida.  ",
          locality_id: "10000000-0000-4000-8000-0000000000aa",
          author_user_id: AUTOR,
          autor: AUTOR,
          cidade: "outra",
        }),
      ),
      contexto,
    )
    expect(resposta.status).toBe(201)
    expect(mock.gravacoes).toHaveLength(1)
    expect(mock.gravacoes[0]?.valores).toEqual({ provider_id: ID, body: "Entrega rápida." })
    const dados = await resposta.json()
    expect(dados.nota).toEqual({
      id: NOTA,
      texto: "Entrega rápida.",
      criadaEm: "2026-11-30T12:00:00Z",
      minha: true,
    })
    expect(JSON.stringify(dados)).not.toContain(AUTOR)
  })

  it.each([
    "{}",
    "[]",
    "{",
    JSON.stringify({ texto: "ab" }),
    JSON.stringify({ texto: "   " }),
    JSON.stringify({ texto: "x".repeat(501) }),
    JSON.stringify({ texto: 12345 }),
  ])("recusa texto inválido antes do banco (%s)", async (corpo) => {
    const mock = cliente()
    autenticar(mock)
    expect((await publicar(req(`negocios/${ID}/notas`, "POST", corpo), contexto)).status).toBe(400)
    expect(mock.from).not.toHaveBeenCalled()
  })

  it("exige JSON", async () => {
    const mock = cliente()
    autenticar(mock)
    expect(
      (
        await publicar(
          req(`negocios/${ID}/notas`, "POST", texto, { ...headers, "content-type": "text/plain" }),
          contexto,
        )
      ).status,
    ).toBe(400)
  })

  it.each([
    [{ code: "42501", message: "segredo do Postgres" }, 403, "recusado"],
    [{ code: "54000", message: "too many notes for this business" }, 429, "limite"],
    [{ code: "54000", message: "too many notes today" }, 429, "limite"],
    [{ code: "23514", message: "segredo do Postgres" }, 400, "dados-invalidos"],
    [{ code: "XX000", message: "segredo do Postgres" }, 503, "escrita-indisponivel"],
  ])("traduz a recusa %j do banco (%d) sem eco", async (erroInsert, status, erro) => {
    autenticar(cliente({ erroInsert }))
    const resposta = await publicar(req(`negocios/${ID}/notas`, "POST", texto), contexto)
    expect(resposta.status).toBe(status)
    const dados = await resposta.json()
    expect(dados.erro).toBe(erro)
    expect(JSON.stringify(dados)).not.toContain("segredo")
  })

  it("o limite diário e o por negócio têm frases diferentes", async () => {
    autenticar(cliente({ erroInsert: { code: "54000", message: "too many notes today" } }))
    const hoje = await (await publicar(req(`negocios/${ID}/notas`, "POST", texto), contexto)).json()
    autenticar(
      cliente({ erroInsert: { code: "54000", message: "too many notes for this business" } }),
    )
    const negocio = await (
      await publicar(req(`negocios/${ID}/notas`, "POST", texto), contexto)
    ).json()
    expect(hoje.mensagem).toContain("hoje")
    expect(negocio.mensagem).toContain("três notas")
  })
})

describe("V1-003 — notas: remoção", () => {
  it("apaga a nota da ficha pelo id do caminho, sob a sessão", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await apagar(req(`negocios/${ID}/notas/${NOTA}`, "DELETE"), contextoDaNota)
    expect(resposta.status).toBe(200)
    expect(mock.gravacoes[0]).toMatchObject({
      metodo: "delete",
      filtros: [
        ["id", NOTA],
        ["provider_id", ID],
      ],
    })
  })

  it("nota de outra pessoa ou inexistente é 404, nunca 200", async () => {
    autenticar(cliente({ apagou: false }))
    const resposta = await apagar(req(`negocios/${ID}/notas/${NOTA}`, "DELETE"), contextoDaNota)
    expect(resposta.status).toBe(404)
  })

  it("conta suspensa ou com exclusão pedida é 403, não 404", async () => {
    autenticar(cliente({ apagou: false, podeEscrever: false }))
    const resposta = await apagar(req(`negocios/${ID}/notas/${NOTA}`, "DELETE"), contextoDaNota)
    expect(resposta.status).toBe(403)
  })

  it("falha do banco é 503 sem eco", async () => {
    autenticar(cliente({ erroDelete: true }))
    const resposta = await apagar(req(`negocios/${ID}/notas/${NOTA}`, "DELETE"), contextoDaNota)
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo")
  })

  it("id da nota fora do formato é 404 sem tocar o banco", async () => {
    const mock = cliente()
    autenticar(mock)
    const ruim = { params: Promise.resolve({ id: ID, notaId: "x" }) }
    expect((await apagar(req(`negocios/${ID}/notas/x`, "DELETE"), ruim)).status).toBe(404)
    expect(mock.from).not.toHaveBeenCalled()
  })
})
