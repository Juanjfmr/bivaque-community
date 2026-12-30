import { beforeEach, describe, expect, it, vi } from "vitest"

const mock = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), user: vi.fn(), aal: vi.fn() }))
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: mock.user,
      mfa: {
        getAuthenticatorAssuranceLevel: mock.aal,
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

import CasoPage from "web/app/(admin)/painel/[kind]/[id]/page"
import FichaPage from "web/app/(admin)/painel/membros/[userId]/page"
import MembrosPage from "web/app/(admin)/painel/membros/page"
import FilaPage from "web/app/(admin)/painel/page"

const ID = "10000000-0000-4000-8000-000000000001"
const caso = (kind: string) => () =>
  CasoPage({ params: Promise.resolve({ kind, id: ID }), searchParams: Promise.resolve({}) })
const pages = [
  ["fila", () => FilaPage()],
  ["membros", () => MembrosPage({ searchParams: Promise.resolve({ q: "abc" }) })],
  ["ficha", () => FichaPage({ params: Promise.resolve({ userId: ID }) })],
  ...[
    "document",
    "verification",
    "support",
    "report",
    "business_suggestion",
    "business_request",
    "guide_entry",
    "guide_correction",
  ].map((kind) => [`caso ${kind}`, caso(kind)] as const),
] as const

beforeEach(() => {
  vi.clearAllMocks()
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal2" }, error: null })
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-placeholder")
  mock.user.mockResolvedValue({ data: { user: { id: ID } }, error: null })
  mock.rpc.mockResolvedValue({ data: false, error: null })
})

describe.each(pages)("página de %s", (_name, render) => {
  it("operador aal1 não carrega dados nem em renderização paralela ao layout", async () => {
    mock.aal.mockResolvedValue({ data: { currentLevel: "aal1" }, error: null })
    mock.rpc.mockResolvedValue({ data: true, error: null })
    await expect(render()).resolves.toBeNull()
    expect(mock.rpc).not.toHaveBeenCalled()
    expect(mock.from).not.toHaveBeenCalled()
  })
  it("recusa não operador sem conteúdo antes de ler dados privilegiados", async () => {
    await expect(render()).resolves.toBeNull()
    expect(mock.rpc.mock.calls).toEqual([["is_current_user_operator", { p_user_id: ID }]])
    expect(mock.from).not.toHaveBeenCalled()
  })

  it("recusa sessão ausente antes de qualquer consulta", async () => {
    mock.user.mockResolvedValue({ data: { user: null }, error: null })
    await expect(render()).resolves.toBeNull()
    expect(mock.rpc).not.toHaveBeenCalled()
    expect(mock.from).not.toHaveBeenCalled()
  })

  it("recusa falha na conferência de operador", async () => {
    mock.rpc.mockResolvedValue({ data: null, error: { code: "unavailable" } })
    await expect(render()).resolves.toBeNull()
    expect(mock.rpc.mock.calls).toEqual([["is_current_user_operator", { p_user_id: ID }]])
    expect(mock.from).not.toHaveBeenCalled()
  })
})
