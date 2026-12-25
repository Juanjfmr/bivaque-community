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
import { AcoesDoCaso } from "web/app/(admin)/painel/acoes-do-caso"
import FilaPage from "web/app/(admin)/painel/page"
import { resolverCaso } from "web/app/(admin)/painel/resolver"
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
  for (const m of ["select", "eq", "not", "in", "order", "limit", "update"]) q[m] = () => q
  return q
}
const rpcs = (mapa: Record<string, unknown>) =>
  mock.rpc.mockImplementation(async (nome: string) =>
    nome === "is_current_user_operator"
      ? { data: true, error: null }
      : { data: mapa[nome] ?? [], error: null },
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

describe.each([
  ["fila", () => FilaPage()],
  [
    "caso",
    () =>
      CasoPage({
        params: Promise.resolve({ kind: "report", id: ID }),
        searchParams: Promise.resolve({}),
      }),
  ],
])("%s sem operador aal2", (_nome, render) => {
  it("não lê dado nenhum com aal1", async () => {
    mock.aal.mockResolvedValue({ data: { currentLevel: "aal1" }, error: null })
    expect(await render()).toBeNull()
    expect(mock.rpc).not.toHaveBeenCalled()
    expect(mock.from).not.toHaveBeenCalled()
  })
  it("não lê dado nenhum para quem não é operador", async () => {
    mock.rpc.mockResolvedValue({ data: false, error: null })
    expect(await render()).toBeNull()
    expect(mock.rpc.mock.calls).toEqual([["is_current_user_operator", { p_user_id: ID }]])
    expect(mock.from).not.toHaveBeenCalled()
  })
})

describe("fila", () => {
  it("vazia diz que não há nada", async () => {
    expect(renderToStaticMarkup((await FilaPage()) as never)).toContain("Nada esperando por você")
  })
  it("falha de leitura não vira fila vazia", async () => {
    mock.rpc.mockImplementation(async (nome: string) =>
      nome === "is_current_user_operator"
        ? { data: true, error: null }
        : { data: null, error: { code: "XX000" } },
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
        form({ acao: tipo === "document" ? "aprovar" : "reprocessar", resposta: "x" }),
      )
      expect(r.status).toBe("erro")
      expect(mock.rpc.mock.calls.every(([n]) => n === "is_current_user_operator")).toBe(true)
    },
  )
})
