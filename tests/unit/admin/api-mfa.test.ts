import { NextRequest } from "next/server"
import { beforeEach, expect, it, vi } from "vitest"

const mock = vi.hoisted(() => ({ user: vi.fn(), aal: vi.fn(), rpc: vi.fn(), probe: vi.fn() }))
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: mock.user,
      mfa: { getAuthenticatorAssuranceLevel: mock.aal },
    },
  }),
}))
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: mock.user,
      mfa: { getAuthenticatorAssuranceLevel: mock.aal },
    },
  }),
}))
vi.mock("web/lib/supabase/server", () => ({ createServerClient: () => ({ rpc: mock.rpc }) }))
vi.mock("web/lib/portal", () => ({ probePortal: mock.probe }))
vi.mock("web/lib/rls-probe", () => ({ runRlsProbe: mock.probe, classifyRlsProbe: vi.fn() }))
vi.mock("web/lib/logger", () => ({ log: { info: vi.fn(), error: vi.fn() } }))

import { GET as admissions } from "web/app/api/admin/admissions/route"
import { POST as removals } from "web/app/api/admin/document-removals/route"
import { GET as portal } from "web/app/api/admin/portal-health/route"
import { POST as reports } from "web/app/api/admin/reports/[id]/route"
import { GET as rls } from "web/app/api/admin/rls-health/route"

const routes = [
  ["admissions", admissions],
  ["portal-health", portal],
  ["rls-health", rls],
  [
    "reports",
    (request: Request) =>
      reports(request, { params: Promise.resolve({ id: "24000000-0000-4000-8000-000000000002" }) }),
  ],
] as const
function request(name: string, via: "bearer" | "cookie" = "bearer") {
  return new NextRequest(`http://localhost:3000/api/admin/${name}`, {
    method: name === "reports" ? "POST" : "GET",
    headers: {
      ...(via === "bearer"
        ? { authorization: "Bearer synthetic-token" }
        : { cookie: "sb-test-auth-token=synthetic-cookie" }),
      origin: "http://localhost:3000",
      "x-bivaque-app": "bivaque-spa",
    },
    ...(name === "reports" ? { body: JSON.stringify({ action: "hide", note: "Regra" }) } : {}),
  })
}
beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-placeholder")
  mock.user.mockResolvedValue({
    data: { user: { id: "operator", email: null, app_metadata: {} } },
    error: null,
  })
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal1" }, error: null })
  mock.rpc.mockImplementation(async (name: string) => ({
    data: name === "is_current_user_operator" ? true : null,
    error: null,
  }))
  mock.probe.mockResolvedValue({ status: "ok" })
})
it.each(routes)("%s recusa aal1 sem payload nem operação", async (name, route) => {
  for (const via of ["bearer", "cookie"] as const) {
    const response = await route(request(name, via))
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ error: "forbidden" })
  }
  expect(mock.rpc).not.toHaveBeenCalled()
  expect(mock.probe).not.toHaveBeenCalled()
})
it.each(routes)("%s permite operador aal2", async (name, route) => {
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal2" }, error: null })
  expect((await route(request(name))).status).toBe(200)
  expect(mock.aal).toHaveBeenCalledWith("synthetic-token")
})
it.each(routes)("%s recusa conflito entre bearer e cookie", async (name, route) => {
  const req = request(name)
  req.cookies.set("sb-test-auth-token", "synthetic-cookie")
  expect((await route(req)).status).toBe(401)
  expect(mock.user).not.toHaveBeenCalled()
  expect(mock.rpc).not.toHaveBeenCalled()
})
it.each(routes)("%s recusa token inválido", async (name, route) => {
  mock.user.mockResolvedValue({ data: { user: null }, error: { message: "invalid" } })
  expect((await route(request(name))).status).toBe(401)
  expect(mock.aal).not.toHaveBeenCalled()
  expect(mock.rpc).not.toHaveBeenCalled()
})
it("cron continua recusando chamada sem segredo, inclusive com bearer", async () => {
  vi.stubEnv("OUTBOX_WORKER_SECRET", "synthetic-worker-secret")
  const response = await removals(request("document-removals"))
  expect(response.status).toBe(403)
  expect(await response.json()).toEqual({ error: "forbidden" })
  expect(mock.rpc).not.toHaveBeenCalled()
})
