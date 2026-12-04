import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// V1-005 — relato privado sobre um negócio. Cliente da SESSÃO sob RLS; `service_role` proibido.
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => {
    throw new Error("service_role não é permitido nestas rotas")
  },
}))

import { CATEGORIAS_DO_RELATO as DA_ROTA } from "web/app/api/app/negocios/[id]/relatos/_categorias"
import { OPTIONS as opcoes, POST as relatar } from "web/app/api/app/negocios/[id]/relatos/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { CATEGORIAS_DO_RELATO as DO_APP } from "../../../../apps/app/lib/dados/negocios"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const BASE = "http://localhost:3000/api/app"
const ID = "10000000-0000-4000-8000-000000000001"
const RELATO = "10000000-0000-4000-8000-0000000000e1"
const USER = "10000000-0000-4000-8000-000000000010"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}
const contexto = { params: Promise.resolve({ id: ID }) }

type Opcoes = {
  erroInsert?: { code: string; message: string }
  podeEscrever?: boolean
  erroPode?: boolean
}

function cliente(opcoes: Opcoes = {}) {
  const inserts: unknown[] = []
  const from = vi.fn((tabela: string) => {
    if (tabela !== "reports") throw new Error(`Tabela inesperada: ${tabela}`)
    const insert = vi.fn((linha: unknown) => {
      inserts.push(linha)
      const alvo = {
        select: () => alvo,
        single: async () =>
          opcoes.erroInsert
            ? { data: null, error: opcoes.erroInsert }
            : { data: { id: RELATO }, error: null },
      }
      return alvo
    })
    return { insert }
  })
  const rpc = vi.fn(async (nome: string) => {
    if (nome !== "can_account_write_content") throw new Error(`RPC inesperada: ${nome}`)
    return opcoes.erroPode
      ? { data: null, error: { code: "XX000", message: "segredo do Postgres" } }
      : { data: opcoes.podeEscrever ?? true, error: null }
  })
  return { client: { from, rpc } as never, from, rpc, inserts }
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

function req(corpo?: unknown, cabecalhos: HeadersInit = headers, metodo = "POST") {
  return new NextRequest(`${BASE}/negocios/${ID}/relatos`, {
    method: metodo,
    headers: cabecalhos,
    ...(corpo === undefined
      ? {}
      : { body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) }),
  })
}
const valido = { categoria: "conduta", explicacao: "Tratou mal uma vizinha." }

beforeEach(() => vi.clearAllMocks())

describe("V1-005 — relato: sessão, porta e CORS", () => {
  it("sem sessão é 401 e não toca o banco", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await relatar(req(valido), contexto)).status).toBe(401)
  })

  it("com sessão indisponível é 503, não 500", async () => {
    resolver.mockResolvedValue({ estado: "indisponivel" } as never)
    expect((await relatar(req(valido), contexto)).status).toBe(503)
  })

  it.each([
    { ...headers, origin: "https://fora.example.invalid" },
    { ...headers, "x-bivaque-app": "errado" },
    { "content-type": "application/json", origin: headers.origin },
  ])("sem a porta de escrita correta é 403 antes do banco", async (cabecalhos) => {
    const mock = cliente()
    autenticar(mock)
    expect((await relatar(req(valido, cabecalhos), contexto)).status).toBe(403)
    expect(mock.from).not.toHaveBeenCalled()
  })

  it("o preflight aceita só a origem permitida e nunca usa curinga com credencial", () => {
    const aceito = opcoes(req(undefined, headers, "OPTIONS"))
    expect(aceito.status).toBe(204)
    expect(aceito.headers.get("access-control-allow-origin")).toBe("http://localhost:3000")
    expect(aceito.headers.get("access-control-allow-origin")).not.toBe("*")
    expect(
      opcoes(req(undefined, { ...headers, origin: "https://fora.example.invalid" }, "OPTIONS"))
        .status,
    ).toBe(403)
  })

  it("não aceita GET: o relato só se escreve, e só o próprio se lê pela Ajuda", async () => {
    const modulo = await import("web/app/api/app/negocios/[id]/relatos/route")
    expect("GET" in modulo).toBe(false)
  })
})

describe("V1-005 — relato: validação antes do banco", () => {
  it("id inválido é 404 sem consulta", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await relatar(req(valido), { params: Promise.resolve({ id: "invalido" }) })
    expect(resposta.status).toBe(404)
    expect(mock.from).not.toHaveBeenCalled()
  })

  it.each([
    ["sem categoria", { explicacao: "x" }],
    ["categoria fora da lista", { categoria: "inventada" }],
    ["categoria que não é texto", { categoria: 7 }],
    ["explicação que não é texto", { categoria: "outro", explicacao: 5 }],
    ["explicação acima de 500", { categoria: "outro", explicacao: "a".repeat(501) }],
  ])("%s é 400 sem tocar no banco", async (_nome, corpo) => {
    const mock = cliente()
    autenticar(mock)
    expect((await relatar(req(corpo), contexto)).status).toBe(400)
    expect(mock.from).not.toHaveBeenCalled()
  })

  it("corpo que não é JSON é 400", async () => {
    const mock = cliente()
    autenticar(mock)
    expect(
      (
        await relatar(
          req("isso nao e json", { ...headers, "content-type": "text/plain" }),
          contexto,
        )
      ).status,
    ).toBe(400)
    expect((await relatar(req("{quebrado"), contexto)).status).toBe(400)
    expect(mock.from).not.toHaveBeenCalled()
  })
})

describe("V1-005 — relato: gravação", () => {
  it("grava só o alvo, a categoria e o motivo: autor e estado não vêm do corpo", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await relatar(
      req({
        ...valido,
        reporter_user_id: "10000000-0000-4000-8000-000000000099",
        status: "resolved",
        review_due_at: "2030-01-01T00:00:00Z",
        resolved_by: USER,
      }),
      contexto,
    )
    expect(resposta.status).toBe(201)
    expect(mock.inserts).toEqual([
      {
        target_type: "provider_profile",
        target_id: ID,
        category: "conduta",
        reason: "Conduta: Tratou mal uma vizinha.",
      },
    ])
  })

  it("a resposta é só o id: sem contagem, prazo, categoria nem estado do negócio", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await relatar(req(valido), contexto)
    expect(await resposta.json()).toEqual({ relato: { id: RELATO } })
  })

  it("a explicação é opcional e o CPF digitado é redigido", async () => {
    const mock = cliente()
    autenticar(mock)
    expect((await relatar(req({ categoria: "seguranca" }), contexto)).status).toBe(201)
    await relatar(
      req({ categoria: "cobranca", explicacao: "Pediu meu CPF 529.982.247-25 antes." }),
      contexto,
    )
    expect(mock.inserts[0]).toMatchObject({ category: "seguranca", reason: "Segurança" })
    const motivo = (mock.inserts[1] as { reason: string }).reason
    expect(motivo).not.toContain("529.982.247-25")
    expect(motivo).toContain("[documento removido]")
  })

  it("conduta e assédio não exigem conversa nem pedido: só o relato, nenhuma outra consulta", async () => {
    const mock = cliente()
    autenticar(mock)
    for (const categoria of ["conduta", "assedio"]) {
      expect((await relatar(req({ categoria }), contexto)).status).toBe(201)
    }
    expect(mock.from.mock.calls.every(([tabela]) => tabela === "reports")).toBe(true)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("a lista de categorias é a mesma da rota e do app", () => {
    expect(DA_ROTA.map((categoria) => categoria.valor)).toEqual(
      DO_APP.map((categoria) => categoria.valor),
    )
    expect(DA_ROTA.map((categoria) => categoria.rotulo)).toEqual(
      DO_APP.map((categoria) => categoria.rotulo),
    )
  })
})

describe("V1-005 — relato: o que cada recusa do banco vira (sem oráculo)", () => {
  it("negócio inexistente ou que a pessoa não vê é o mesmo 404", async () => {
    const mock = cliente({ erroInsert: { code: "P0002", message: "business not found" } })
    autenticar(mock)
    const resposta = await relatar(req(valido), contexto)
    expect(resposta.status).toBe(404)
    expect(await resposta.json()).toEqual({ erro: "negocio-nao-encontrado" })
  })

  it("a duplicata da própria pessoa e a da família são a MESMA resposta", async () => {
    const propria = cliente({ erroInsert: { code: "23505", message: "duplicate report" } })
    autenticar(propria)
    const a = await relatar(req(valido), contexto)
    const indice = cliente({
      erroInsert: { code: "23505", message: "duplicate key value violates unique constraint" },
    })
    autenticar(indice)
    const b = await relatar(req(valido), contexto)
    expect(a.status).toBe(409)
    expect(b.status).toBe(409)
    const corpo = await a.json()
    expect(corpo).toEqual(await b.json())
    expect(corpo.erro).toBe("ja-relatado")
    // Nada de quem relatou, nem de "você" ou "seu familiar" em particular.
    expect(JSON.stringify(corpo)).not.toMatch(/titular|familiar [a-z]+ relatou|user|uuid/i)
  })

  it("o teto diário é 429", async () => {
    autenticar(cliente({ erroInsert: { code: "54000", message: "too many reports today" } }))
    const resposta = await relatar(req(valido), contexto)
    expect(resposta.status).toBe(429)
    // A frase vale para a conta e para a família: não diz quem da família usou a vaga.
    const corpo = await resposta.json()
    expect(corpo.erro).toBe("limite")
    expect(corpo.mensagem).toBe("Sua conta ou sua família já enviou o máximo de relatos hoje.")
  })

  it("categoria recusada pelo banco é 400", async () => {
    autenticar(cliente({ erroInsert: { code: "22023", message: "invalid report category" } }))
    expect((await relatar(req(valido), contexto)).status).toBe(400)
  })

  it("conta com veto (suspensa ou exclusão pedida) recebe a frase da conta, não a da cidade", async () => {
    const mock = cliente({
      erroInsert: { code: "42501", message: "account cannot write content" },
      podeEscrever: false,
    })
    autenticar(mock)
    const resposta = await relatar(req(valido), contexto)
    expect(resposta.status).toBe(403)
    expect((await resposta.json()).mensagem).toBe("Sua conta não pode enviar relatos agora.")
  })

  it("recusa de quem não é de cidade nenhuma tem frase própria", async () => {
    autenticar(
      cliente({
        erroInsert: { code: "42501", message: "new row violates row-level security policy" },
        podeEscrever: true,
      }),
    )
    const resposta = await relatar(req(valido), contexto)
    expect(resposta.status).toBe(403)
    expect((await resposta.json()).mensagem).toMatch(/cidade/)
  })

  it("falha ao conferir a conta é 503, nunca um 403 inventado", async () => {
    autenticar(
      cliente({
        erroInsert: { code: "42501", message: "account cannot write content" },
        erroPode: true,
      }),
    )
    expect((await relatar(req(valido), contexto)).status).toBe(503)
  })

  it("o dono não relata o próprio negócio", async () => {
    autenticar(
      cliente({ erroInsert: { code: "P0001", message: "cannot report your own content" } }),
    )
    const resposta = await relatar(req(valido), contexto)
    expect(resposta.status).toBe(403)
    expect((await resposta.json()).erro).toBe("proprio-negocio")
  })

  it("erro desconhecido é 503 sem eco do Postgres", async () => {
    autenticar(cliente({ erroInsert: { code: "XX000", message: "segredo do Postgres" } }))
    const resposta = await relatar(req(valido), contexto)
    expect(resposta.status).toBe(503)
    expect(JSON.stringify(await resposta.json())).not.toContain("segredo")
  })
})
