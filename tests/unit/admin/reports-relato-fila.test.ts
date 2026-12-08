import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// V1-005 — a fila do operador mostra a categoria do relato, o prazo de revisão e o número de
// famílias, e ordena pelo que oculta o negócio e pelo prazo, não só pela data. A ordem e os rótulos
// são funções puras (provadas sem banco); as duas telas são renderizadas com a fila simulada.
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
  createServerClient: () => ({ rpc: mock.rpc, from: mock.from }),
}))
vi.mock("web/lib/logger", () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))

import ReportPage from "web/app/(admin)/reports/[id]/page"
import ReportsPage from "web/app/(admin)/reports/page"
import {
  applyFilters,
  CATEGORY_LABELS,
  comparePriority,
  deadlineLabel,
  familiesLabel,
  hidesTarget,
  parseQueueParams,
  type ReportRow,
} from "web/app/(admin)/reports/targets"

const OP = "10000000-0000-4000-8000-0000000000d1"
const NEGOCIO = "30000000-0000-4000-8000-000000000010"
const R_SEG = "a7000000-0000-4000-8000-000000000001"
const R_SEG_2 = "a7000000-0000-4000-8000-000000000002"
const R_CONDUTA = "a7000000-0000-4000-8000-000000000003"
const R_POST = "a7000000-0000-4000-8000-000000000004"
const AGORA = Date.parse("2026-12-03T15:00:00Z")

function linha(overrides: Partial<ReportRow> = {}): ReportRow {
  return {
    id: R_POST,
    target_type: "post",
    target_id: "22222222-2222-2222-2222-222222222222",
    reason: "Spam",
    created_at: "2026-12-01T10:00:00.000Z",
    status: "open",
    resolved_at: null,
    operator_note: null,
    excerpt: "Publicação",
    authorName: null,
    communityName: null,
    contentCreatedAt: null,
    openReportsOnTarget: 1,
    category: null,
    reviewDueAt: null,
    openFamilies: null,
    ...overrides,
  }
}

describe("fila: prioridade do relato", () => {
  const seguranca = linha({
    id: R_SEG,
    target_type: "provider_profile",
    category: "seguranca",
    created_at: "2026-12-03T10:00:00Z",
    reviewDueAt: "2026-12-04T10:00:00Z",
  })
  const segurancaMaisCurta = linha({
    id: R_SEG_2,
    target_type: "provider_profile",
    category: "seguranca",
    created_at: "2026-12-03T11:00:00Z",
    reviewDueAt: "2026-12-03T20:00:00Z",
  })
  const conduta = linha({
    id: R_CONDUTA,
    target_type: "provider_profile",
    category: "conduta",
    created_at: "2026-12-02T10:00:00Z",
    reviewDueAt: "2026-12-03T16:00:00Z",
  })
  const antiga = linha({ id: R_POST, created_at: "2026-11-01T10:00:00Z" })

  it("só o relato aberto de segurança oculta o negócio", () => {
    expect(hidesTarget(seguranca)).toBe(true)
    expect(hidesTarget(conduta)).toBe(false)
    expect(hidesTarget(antiga)).toBe(false)
    expect(hidesTarget({ ...seguranca, status: "resolved" })).toBe(false)
  })

  it("segurança vem antes de conduta mesmo com prazo mais longo, e o prazo desempata", () => {
    const ordenada = applyFilters([antiga, conduta, seguranca, segurancaMaisCurta], {
      ...parseQueueParams({}),
    })
    expect(ordenada.map((item) => item.id)).toEqual([R_SEG_2, R_SEG, R_CONDUTA, R_POST])
  })

  it("a data (antigas ou recentes) só desempata dentro do mesmo nível", () => {
    const outra = linha({
      id: "a7000000-0000-4000-8000-000000000009",
      created_at: "2026-12-02T10:00:00Z",
    })
    const antigas = applyFilters([outra, antiga], parseQueueParams({}))
    expect(antigas.map((item) => item.id)).toEqual([antiga.id, outra.id])
    const recentes = applyFilters([antiga, outra], parseQueueParams({ ordem: "recentes" }))
    expect(recentes.map((item) => item.id)).toEqual([outra.id, antiga.id])
    // mesmo em "recentes", o que oculta o negócio continua na frente
    const mista = applyFilters([antiga, outra, seguranca], parseQueueParams({ ordem: "recentes" }))
    expect(mista[0]?.id).toBe(R_SEG)
  })

  it("linha concluída não tem prioridade nem prazo", () => {
    const concluida = { ...seguranca, status: "resolved" as const }
    expect(comparePriority(concluida, antiga)).toBe(0)
  })

  it("rótulos: categoria, famílias e prazo (restante e vencido), sem inventar prazo", () => {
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
  for (const metodo of ["select", "eq", "in", "order", "limit"]) consulta[metodo] = () => consulta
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

describe("telas do operador: relato de negócio", () => {
  it("a fila mostra categoria, prazo e famílias, e põe a segurança na frente", async () => {
    const html = renderToStaticMarkup(
      createElement("div", null, await ReportsPage({ searchParams: Promise.resolve({}) })),
    )
    expect(html).toContain("Categoria: Segurança")
    expect(html).toContain("Categoria: Conduta")
    expect(html).toContain("Oculta o negócio da listagem e da busca")
    expect(html).toMatch(/Prazo de revisão: [^<]*restam/)
    expect(html).toContain("2 famílias com relato aberto")
    // a segurança (a mais recente) vem antes da conduta e do post antigo
    const ordem = [R_SEG, R_CONDUTA, R_POST].map((id) => html.indexOf(`/reports/${id}`))
    expect(ordem.every((posicao) => posicao > 0)).toBe(true)
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem)
    // só o relato de segurança diz que oculta
    expect(html.match(/Oculta o negócio da listagem e da busca/g)).toHaveLength(1)
  })

  it("a denúncia comum não ganha categoria, prazo nem famílias", async () => {
    mock.rpc.mockImplementation(async (nome: string) => ({
      data:
        nome === "is_current_user_operator"
          ? true
          : nome === "list_open_reports"
            ? [FILA[1]]
            : null,
      error: null,
    }))
    const html = renderToStaticMarkup(
      createElement("div", null, await ReportsPage({ searchParams: Promise.resolve({}) })),
    )
    expect(html).not.toContain("Categoria:")
    expect(html).not.toContain("Prazo de revisão:")
    expect(html).not.toContain("famílias com relato")
    expect(html).not.toContain("Oculta o negócio")
  })

  it("a análise do relato mostra categoria, prazo e famílias", async () => {
    const html = renderToStaticMarkup(
      createElement("div", null, await ReportPage({ params: Promise.resolve({ id: R_SEG }) })),
    )
    expect(html).toContain("Categoria do relato")
    expect(html).toContain("Segurança")
    expect(html).toContain("oculta o negócio da listagem e da busca até a decisão")
    expect(html).toContain("Prazo de revisão")
    expect(html).toContain("Famílias com relato aberto")
    expect(html).toContain("2 famílias")
  })

  it("a análise de uma denúncia comum não mostra o bloco do relato", async () => {
    const html = renderToStaticMarkup(
      createElement("div", null, await ReportPage({ params: Promise.resolve({ id: R_POST }) })),
    )
    expect(html).not.toContain("Categoria do relato")
    expect(html).not.toContain("Famílias com relato aberto")
  })
})
