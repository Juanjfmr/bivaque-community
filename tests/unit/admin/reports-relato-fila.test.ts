import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// V1-005 — o caso de um relato mostra a categoria, o prazo de revisão e o número de famílias. A
// ordem da fila (segurança e prazo na frente) é do banco (`operator_queue`, pgTAP).
const mock = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), user: vi.fn() }))
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: mock.user,
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: { currentLevel: "aal2" },
          error: null,
        }),
      },
    },
  }),
}))
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [] }) }))
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND")
  },
}))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => ({
    rpc: mock.rpc,
    from: mock.from,
    auth: { admin: { getUserById: async () => ({ data: { user: null }, error: null }) } },
  }),
}))
vi.mock("web/lib/logger", () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))

import CasoPage from "web/app/(admin)/painel/[kind]/[id]/page"
import { CATEGORY_LABELS, deadlineLabel, familiesLabel } from "web/lib/admin/report-targets"

const OP = "10000000-0000-4000-8000-0000000000d1"
const NEGOCIO = "30000000-0000-4000-8000-000000000010"
const R_SEG = "a7000000-0000-4000-8000-000000000001"
const R_SEG_2 = "a7000000-0000-4000-8000-000000000002"
const R_CONDUTA = "a7000000-0000-4000-8000-000000000003"
const R_POST = "a7000000-0000-4000-8000-000000000004"
const AGORA = Date.parse("2026-12-03T15:00:00Z")

describe("rótulos do relato", () => {
  it("categoria, famílias e prazo (restante e vencido), sem inventar prazo", () => {
    expect(CATEGORY_LABELS["seguranca"]).toBe("Segurança")
    expect(CATEGORY_LABELS["assedio"]).toBe("Assédio")
    expect(familiesLabel(1)).toBe("1 família")
    expect(familiesLabel(2)).toBe("2 famílias")
    expect(deadlineLabel("2026-12-03T20:30:00Z", AGORA)).toMatch(/restam 5 h 30 min$/)
    expect(deadlineLabel("2026-12-03T14:00:00Z", AGORA)).toMatch(/— vencido$/)
    expect(deadlineLabel(null, AGORA)).toBe("")
    expect(deadlineLabel("lixo", AGORA)).toBe("")
  })
})

const FILA = [
  {
    id: R_CONDUTA,
    target_type: "provider_profile",
    target_id: NEGOCIO,
    reason: "Conduta: grosseria",
    created_at: "2026-12-01T10:00:00Z",
    target_excerpt: "Marmitas da Ju",
    target_author_name: "Ju",
    open_reports_on_target: 2,
    report_category: "conduta",
    review_due_at: "2099-12-03T23:00:00Z",
    open_families_on_target: 2,
  },
  {
    id: R_POST,
    target_type: "post",
    target_id: "22222222-2222-2222-2222-222222222222",
    reason: "Spam",
    created_at: "2026-11-01T10:00:00Z",
    target_excerpt: "Publicação antiga",
    target_author_name: null,
    open_reports_on_target: 1,
    report_category: null,
    review_due_at: null,
    open_families_on_target: null,
  },
  {
    id: R_SEG,
    target_type: "provider_profile",
    target_id: NEGOCIO,
    reason: "Seguranca: fios soltos",
    created_at: "2026-12-03T09:00:00Z",
    target_excerpt: "Marmitas da Ju",
    target_author_name: "Ju",
    open_reports_on_target: 2,
    report_category: "seguranca",
    review_due_at: "2099-12-04T09:00:00Z",
    open_families_on_target: 2,
  },
]

function cadeia(resultado: { data: unknown; error: unknown }) {
  const consulta: Record<string, unknown> = {}
  for (const metodo of ["select", "eq", "not", "in", "order", "limit"])
    consulta[metodo] = () => consulta
  consulta["maybeSingle"] = async () => resultado
  // biome-ignore lint/suspicious/noThenProperty: builder awaitable do Supabase
  Object.defineProperty(consulta, "then", {
    value: (resolve: (valor: unknown) => unknown) => Promise.resolve(resolve(resultado)),
  })
  return consulta
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-placeholder")
  mock.user.mockResolvedValue({ data: { user: { id: OP } }, error: null })
  mock.rpc.mockImplementation(async (nome: string) => ({
    data: nome === "is_current_user_operator" ? true : nome === "list_open_reports" ? FILA : null,
    error: null,
  }))
  mock.from.mockImplementation(() => cadeia({ data: [], error: null }))
})

const analisar = async (id: string) =>
  renderToStaticMarkup(
    createElement(
      "div",
      null,
      await CasoPage({
        params: Promise.resolve({ kind: "report", id }),
        searchParams: Promise.resolve({}),
      }),
    ),
  )

describe("caso do operador: relato de negócio", () => {
  it("mostra categoria, prazo e famílias, e avisa que o negócio está oculto", async () => {
    const html = await analisar(R_SEG)
    expect(html).toContain("Categoria")
    expect(html).toContain("Segurança")
    expect(html).toContain("oculta o negócio da listagem e da busca até a decisão")
    expect(html).toContain("Prazo de revisão")
    expect(html).toContain("Famílias com relato aberto")
    expect(html).toContain("2 famílias")
  })

  it("a denúncia comum não ganha categoria, prazo nem famílias", async () => {
    const html = await analisar(R_POST)
    expect(html).not.toContain("Categoria")
    expect(html).not.toContain("Prazo de revisão")
    expect(html).not.toContain("Famílias com relato")
    expect(html).not.toContain("oculta o negócio")
  })
})
