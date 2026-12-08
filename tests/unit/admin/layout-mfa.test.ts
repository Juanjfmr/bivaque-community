import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, expect, it, vi } from "vitest"

const mock = vi.hoisted(() => ({ operator: vi.fn(), pending: vi.fn() }))
vi.mock("web/lib/admin/operator", () => ({
  requireOperatorId: mock.operator,
  requireOperatorPendingMfa: mock.pending,
}))
vi.mock("web/lib/supabase/server", () => ({ createServerClient: () => ({}) }))
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(path)
  },
}))

import AdminLayout from "web/app/(admin)/layout"
import { OperatorMfa } from "web/app/(admin)/operator-mfa"

beforeEach(() => {
  vi.resetAllMocks()
  mock.operator.mockResolvedValue(null)
})
it.each([null, "verified-factor"])(
  "aal1 recebe somente MFA (%s), sem children ou navegação",
  async (factorId) => {
    mock.pending.mockResolvedValue({ factorId })
    const page = await AdminLayout({ children: "PRIVATE-PANEL-DATA" })
    expect(page.type).toBe(OperatorMfa)
    const html = renderToStaticMarkup(page)
    expect(html).not.toContain("PRIVATE-PANEL-DATA")
    expect(html).not.toContain("/admissions")
    expect(html).not.toContain("<nav")
    expect(html).toContain(factorId ? "Confirmar acesso" : "Cadastrar autenticador")
  },
)
it("aal2 recebe o painel e não consulta pendência", async () => {
  mock.operator.mockResolvedValue("operator")
  const page = await AdminLayout({ children: createElement("p", null, "PRIVATE-PANEL-DATA") })
  expect(page.type).not.toBe(OperatorMfa)
  expect(mock.pending).not.toHaveBeenCalled()
})
it("membro comum não recebe tela de MFA", async () => {
  mock.pending.mockResolvedValue(null)
  await expect(AdminLayout({ children: "PRIVATE-PANEL-DATA" })).rejects.toThrow("/community")
})
