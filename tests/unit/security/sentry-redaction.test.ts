import { beforeEach, describe, expect, it, vi } from "vitest"

const sentry = vi.hoisted(() => ({ init: vi.fn(), httpIntegration: vi.fn((options) => options) }))
vi.mock("@sentry/nextjs", () => sentry)

describe.each(["server", "edge"])("Sentry %s", (runtime) => {
  beforeEach(() => {
    vi.resetModules()
    sentry.init.mockClear()
  })

  it("limpa eventos e breadcrumbs sem remover códigos comuns", async () => {
    if (runtime === "server") await import("../../../apps/web/sentry.server.config")
    else await import("../../../apps/web/sentry.edge.config")
    const options = sentry.init.mock.calls[0]?.[0]
    for (const hook of [options.beforeSend, options.beforeBreadcrumb]) {
      for (const path of [
        "/api/app/entry/otp/verify",
        "/api/app/entry/work-email/?origem=teste",
        "/api/app/entry/work-email/confirm/",
      ]) {
        const result = hook({
          request: {
            url: `https://example.test${path}`,
            data: { code: "segredo" },
          },
          data: { url: "bivaque://auth-callback?code=segredo", code: "erro-comum" },
        })
        expect(JSON.stringify(result)).not.toContain("segredo")
        expect(result.data.code).toBe("erro-comum")
        expect(result.request.data).toBeUndefined()
      }
    }
  })
})

it("desativa captura do corpo apenas nas rotas privadas do servidor", async () => {
  vi.resetModules()
  await import("../../../apps/web/sentry.server.config")
  const options = sentry.httpIntegration.mock.calls.at(-1)?.[0]
  for (const path of [
    "/api/app/sessao/token",
    "/api/app/sessao/renovar/?x=1",
    "/api/app/entry/cpf",
    "/api/app/entry/invite/",
    "/api/app/entry/invite/preview?origem=app",
    "/api/app/entry/otp/verify/",
    "/api/app/entry/work-email/?x=1",
    "/api/app/entry/work-email/confirm/",
    "/api/app/voce/sair",
    "/api/app/negocios/10000000-0000-4000-8000-000000000001/reivindicacao",
  ]) {
    expect(options.ignoreIncomingRequestBody(path)).toBe(true)
  }
  for (const path of [
    "/api/app/entry/otp",
    "/api/app/entry/cpf-outro",
    "/api/app/entry/invite/preview/outro",
    "/api/app/entry/work-email-outro",
    "/api/app/voce/sair-outro",
    "/api/app/sessao-extra",
    "/api/app/negocios/10000000-0000-4000-8000-000000000001/pedidos",
    "/api/app/negocios/10000000-0000-4000-8000-000000000001/reivindicacao/x",
  ]) {
    expect(options.ignoreIncomingRequestBody(path)).toBe(false)
  }
})
