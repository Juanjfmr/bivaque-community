import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mock = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), user: vi.fn(), aal: vi.fn() }))
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getUser: mock.user, mfa: { getAuthenticatorAssuranceLevel: mock.aal } },
  }),
}))
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [] }) }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => ({
    rpc: mock.rpc,
    from: mock.from,
    auth: { admin: { getUserById: async () => ({ data: { user: null }, error: null }) } },
  }),
}))

import CasoPage from "web/app/(admin)/painel/[kind]/[id]/page"
import { AcoesDoCaso, enviarSemLimpar } from "web/app/(admin)/painel/acoes-do-caso"
import FichaPage from "web/app/(admin)/painel/membros/[userId]/page"
import MembrosPage from "web/app/(admin)/painel/membros/page"
import FilaPage from "web/app/(admin)/painel/page"
import { mudarSuspensao, resolverCaso } from "web/app/(admin)/painel/resolver"
import { destinoDoRegistro } from "web/app/(admin)/painel/resolvidos"
import { prazo, textosDaFila } from "web/app/(admin)/painel/rotulos"

const ID = "10000000-0000-4000-8000-000000000001"
const parado = { status: "parado", mensagem: "" } as const

/** Cadeia do PostgREST: qualquer filtro devolve ela mesma e o `await` entrega o resultado. */
function consulta(resultado: { data: unknown; error: unknown }) {
  const q: Record<string, unknown> = {
    // biome-ignore lint/suspicious/noThenProperty: imita o PostgREST, que é aguardável.
    then: (ok: (v: unknown) => unknown) => Promise.resolve(resultado).then(ok),
    maybeSingle: async () => resultado,
    single: async () => resultado,
  }
  for (const m of ["select", "eq", "not", "in", "or", "order", "limit", "range", "update"])
    q[m] = () => q
  return q
}
const rpcs = (mapa: Record<string, unknown>) =>
  mock.rpc.mockImplementation((nome: string) =>
    consulta(
      nome === "is_current_user_operator"
        ? { data: true, error: null }
        : { data: mapa[nome] ?? [], error: null },
    ),
  )
const abrir = async (kind: string) =>
  renderToStaticMarkup(
    (await CasoPage({
      params: Promise.resolve({ kind, id: ID }),
      searchParams: Promise.resolve({}),
    })) as never,
  )

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-placeholder")
  mock.user.mockResolvedValue({ data: { user: { id: ID } }, error: null })
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal2" }, error: null })
  mock.from.mockReturnValue(consulta({ data: [], error: null }))
  rpcs({})
})

describe("fila", () => {
  it("vazia diz que não há nada", async () => {
    expect(renderToStaticMarkup((await FilaPage()) as never)).toContain("Nada esperando por você")
  })
  it("falha de leitura não vira fila vazia", async () => {
    mock.rpc.mockImplementation((nome: string) =>
      consulta(
        nome === "is_current_user_operator"
          ? { data: true, error: null }
          : { data: null, error: { code: "XX000" } },
      ),
    )
    const html = renderToStaticMarkup((await FilaPage()) as never)
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("Nada esperando")
  })
  it("mantém a ordem do banco e abre o caso sem pedir ID", async () => {
    const linha = { created_at: "2026-12-01T10:00:00Z", member_id: null, total: 2, detail: "x" }
    rpcs({
      operator_queue: [
        {
          ...linha,
          kind: "report",
          id: ID,
          priority: 0,
          title: "post",
          due_at: "2026-12-02T10:00Z",
        },
        { ...linha, kind: "support", id: ID, priority: 1, title: "conta", due_at: null },
      ],
    })
    const html = renderToStaticMarkup((await FilaPage()) as never)
    expect(html).toContain(`/painel/report/${ID}`)
    expect(html.indexOf("Relato de segurança")).toBeLessThan(
      html.indexOf("Minha conta e meus dados"),
    )
  })
  it("textos, prazo e destino do registro", () => {
    expect(textosDaFila({ kind: "business_request", title: "N", detail: "remove" }).detalhe).toBe(
      "Quer remover a ficha",
    )
    const agora = Date.parse("2026-12-03T10:00:00Z")
    expect(prazo({ createdAt: "2026-12-01T10:00:00Z", dueAt: null }, agora).texto).toBe(
      "Esperando há 2 dias",
    )
    expect(prazo({ createdAt: "", dueAt: "2026-12-03T07:00:00Z" }, agora)).toEqual({
      texto: "Vencido há 3 h",
      vencido: true,
    })
    expect(destinoDoRegistro("user", ID, "suspension_applied")).toBe(`/painel/membros/${ID}`)
    expect(destinoDoRegistro("verification_queue", ID, "x")).toBeNull()
  })
})

describe("caso decidido não vira tela de erro", () => {
  const evento = {
    id: ID,
    action: "provider_suggestion_published",
    target_type: "provider_suggestion",
    target_id: ID,
    reason: null,
    actor_email: "op@example.invalid",
    created_at: "2026-12-03T10:00:00Z",
    expires_at: null,
  }
  it.each(["business_suggestion", "document", "guide_correction"])(
    "%s fora da fila mostra o registro",
    async (kind) => {
      rpcs({ operator_case_history: [evento] })
      const html = await abrir(kind)
      expect(html).toContain("Caso resolvido")
      expect(html).toContain("op@example.invalid")
      expect(html).not.toContain("Não encontrei")
    },
  )
  it("sem dado e sem registro, aí sim não existe", async () => {
    expect(await abrir("business_suggestion")).toContain("Não encontrei este caso")
  })
  it("o aviso do que foi gravado sai do mesmo componente com o caso já fechado", () => {
    const html = renderToStaticMarkup(
      createElement(AcoesDoCaso, {
        action: async () => parado,
        acoes: { tipo: "nenhuma" },
        aberto: false,
        memberId: null,
      }),
    )
    expect(html).toContain('aria-label="Ações"')
    expect(html).not.toContain("<form")
  })
})

describe("falhas temporárias e listas recolhidas", () => {
  const linha = {
    created_at: "2026-12-01T10:00:00Z",
    member_id: ID,
    due_at: null,
    detail: "x",
    total: 150,
    temporary_failures: 149,
    signup_at: "2026-11-30T13:05:00Z",
  }
  it("conta só o que se decide, recolhe as falhas e oferece ver mais", async () => {
    rpcs({
      operator_queue: [
        { ...linha, kind: "document", id: ID, priority: 1, title: "Sem nome" },
        { ...linha, kind: "verification", id: ID, priority: 3, title: "Sem nome" },
      ],
    })
    const html = renderToStaticMarkup((await FilaPage()) as never)
    expect(html).toContain("1 caso esperando")
    expect(html).toContain("149 verificações com falha temporária")
    expect(html).toContain("Sem nome · cadastro de 30/11/2026")
    expect(html).toContain('href="/painel?pagina=2"')
    expect(html.indexOf("Documento")).toBeLessThan(html.indexOf("149 verificações"))
  })
  it("lista quem está em análise sem documento", async () => {
    rpcs({
      list_verification_queue: [
        { user_id: ID, display_name: "Em Análise", created_at: "2026-12-01T10:00:00Z" },
      ],
    })
    const html = renderToStaticMarkup((await FilaPage()) as never)
    expect(html).toContain("Cadastros em análise (1)")
    expect(html).toContain(`/painel/verification/${ID}`)
  })
  it("resolvidos mostram quem decidiu", async () => {
    mock.from.mockReturnValue(
      consulta({
        data: [
          {
            id: ID,
            actor_id: null,
            action: "report_hide",
            target_type: "report",
            target_id: ID,
            created_at: "2026-12-01T10:00:00Z",
          },
        ],
        error: null,
      }),
    )
    expect(renderToStaticMarkup((await FilaPage()) as never)).toContain("sistema")
  })
})

describe("verificação", () => {
  it("conta que não existe na fila nem tem registro não é encontrada", async () => {
    expect(await abrir("verification")).toContain("Não encontrei este caso")
  })
  it("com documento pendente leva ao documento", async () => {
    rpcs({ list_verification_documents: [{ user_id: ID, document_id: ID }] })
    await expect(abrir("verification")).rejects.toMatchObject({
      digest: expect.stringContaining(`/painel/document/${ID}`),
    })
  })
  it("não oferece tentar a verificação de novo", async () => {
    rpcs({
      list_verification_queue: [
        { user_id: ID, status: "temporary_error", created_at: "2026-12-01T10:00:00Z" },
      ],
    })
    const html = await abrir("verification")
    expect(html).toContain("Recusar cadastro")
    expect(html).not.toMatch(/tentar a verificação|tentar agora|reprocessar/i)
  })
})

describe("envio sem limpar o formulário", () => {
  it("cancela o envio padrão, que no React apaga os campos, e leva o botão clicado", () => {
    const enviar = vi.fn()
    const preventDefault = vi.fn()
    const botao = {}
    const Original = globalThis.FormData
    const argumentos: unknown[] = []
    vi.stubGlobal(
      "FormData",
      class extends Original {
        constructor(...args: unknown[]) {
          super()
          argumentos.push(...args)
        }
      },
    )
    const alvo = {}
    enviarSemLimpar(enviar)({
      preventDefault,
      currentTarget: alvo,
      nativeEvent: { submitter: botao },
    } as never)
    vi.unstubAllGlobals()
    expect(preventDefault).toHaveBeenCalled()
    expect(argumentos).toEqual([alvo, botao])
    expect(enviar).toHaveBeenCalledOnce()
  })
})

describe("resolverCaso", () => {
  const form = (campos: Record<string, string>) => {
    const f = new FormData()
    for (const [k, v] of Object.entries(campos)) f.set(k, v)
    return f
  }
  it("decide a denúncia pela ação do fluxo", async () => {
    rpcs({})
    const r = await resolverCaso("report", ID, parado, form({ acao: "ocultar", motivo: "" }))
    expect(r.status).toBe("ok")
    expect(mock.rpc).toHaveBeenCalledWith(
      "resolve_report",
      expect.objectContaining({ p_report_id: ID, p_action: "hide" }),
    )
  })
  it("aprova item do Guia e recusa o que já saiu da fila", async () => {
    mock.from.mockReturnValue(consulta({ data: { id: ID }, error: null }))
    expect((await resolverCaso("guide_entry", ID, parado, form({ acao: "approve" }))).status).toBe(
      "ok",
    )
    mock.from.mockReturnValue(consulta({ data: null, error: { code: "PGRST116" } }))
    expect((await resolverCaso("guide_entry", ID, parado, form({ acao: "approve" }))).status).toBe(
      "erro",
    )
  })
  it.each(["document", "verification", "report", "support", "guide_entry"] as const)(
    "%s recusa quem não é operador",
    async (tipo) => {
      mock.rpc.mockResolvedValue({ data: false, error: null })
      const r = await resolverCaso(
        tipo,
        ID,
        parado,
        form({ acao: tipo === "document" ? "aprovar" : "recusar-cadastro", resposta: "x" }),
      )
      expect(r.status).toBe("erro")
      expect(mock.rpc.mock.calls.every(([n]) => n === "is_current_user_operator")).toBe(true)
    },
  )
})

describe("membros", () => {
  const ficha = {
    user_id: ID,
    display_name: "Pessoa Teste",
    joined_at: "2026-11-01T10:00:00Z",
    city: null,
    verification: null,
    signup: { step: "vinculo", consent_accepted: true, has_city: false, has_profile: false },
    suspension: null,
    deletion: null,
    reports: { received: 1, made: 0 },
    content: { posts: 0, comments: 0, questions: 0, replies: 0, listings: 0, events: 0, groups: 0 },
    family: [],
    cases: [],
    history_target_ids: [ID],
  }
  const abrirFicha = async () =>
    renderToStaticMarkup((await FichaPage({ params: Promise.resolve({ userId: ID }) })) as never)

  it("ficha mostra o passo do cadastro e suspende sem pedir ID", async () => {
    rpcs({ operator_read_member: ficha })
    const html = await abrirFicha()
    expect(html).toContain("Parou em: Comprovando o vínculo")
    expect(html).toContain("Suspender conta")
    expect(html).not.toContain('name="userId"')
  })
  it("conta suspensa oferece reativar", async () => {
    rpcs({
      operator_read_member: {
        ...ficha,
        suspension: { since: "2026-12-01T10:00:00Z", expires_at: null },
      },
    })
    expect(await abrirFicha()).toContain("Reativar conta")
  })
  it("busca curta não consulta; busca vazia diz que não achou", async () => {
    const buscar = async (q: string) =>
      renderToStaticMarkup((await MembrosPage({ searchParams: Promise.resolve({ q }) })) as never)
    expect(await buscar("ab")).toContain("pelo menos 3 letras")
    expect(mock.rpc).not.toHaveBeenCalledWith("operator_search_members", expect.anything())
    expect(await buscar("abc")).toContain("Ninguém encontrado")
  })
  it("mais de 20 resultados avisa e a busca esconde as suspensas", async () => {
    rpcs({
      operator_search_members: Array.from({ length: 21 }, (_, i) => ({
        user_id: `${i}`,
        display_name: `Pessoa ${i}`,
      })),
    })
    const html = renderToStaticMarkup(
      (await MembrosPage({ searchParams: Promise.resolve({ q: "pessoa" }) })) as never,
    )
    expect(html).toContain("Há mais de 20 resultados")
    expect(html).not.toContain("Pessoa 20<")
    expect(html).not.toContain("Contas suspensas")
  })
  it("ficha lista chamados e denúncias ligados", async () => {
    rpcs({
      operator_read_member: {
        ...ficha,
        cases: [
          {
            kind: "report",
            id: ID,
            relation: "received",
            subject: "post",
            status: "open",
            created_at: "2026-12-01T10:00:00Z",
          },
        ],
      },
    })
    const html = await abrirFicha()
    expect(html).toContain("Denúncia recebida: Publicação (aberta)")
    expect(html).toContain(`/painel/report/${ID}`)
  })
  it("não lê ficha nem lista para quem não é operador", async () => {
    mock.rpc.mockResolvedValue({ data: false, error: null })
    expect(await FichaPage({ params: Promise.resolve({ userId: ID }) })).toBeNull()
    expect(await MembrosPage({ searchParams: Promise.resolve({ q: "abc" }) })).toBeNull()
    expect(mock.from).not.toHaveBeenCalled()
    expect(mock.rpc.mock.calls.every(([n]) => n === "is_current_user_operator")).toBe(true)
  })
  it("reativa pela ficha", async () => {
    rpcs({})
    const f = new FormData()
    f.set("acao", "reativar")
    f.set("motivo", "Revisto")
    expect((await mudarSuspensao(ID, parado, f)).status).toBe("ok")
    expect(mock.rpc).toHaveBeenCalledWith(
      "operator_end_suspension",
      expect.objectContaining({ p_user_id: ID }),
    )
  })
})
