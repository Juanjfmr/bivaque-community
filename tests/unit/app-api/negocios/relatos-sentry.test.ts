import { beforeEach, describe, expect, it, vi } from "vitest"
import { scrubEvent } from "../../../../packages/domain/src/pii-scrub"

// V1-005 — o relato (texto livre sobre outra pessoa) e o desapego de Mudança (endereço de
// retirada) não podem ter o corpo capturado pelo Sentry, nem por requisição nem por evento.
const sentry = vi.hoisted(() => ({ init: vi.fn(), httpIntegration: vi.fn((options) => options) }))
vi.mock("@sentry/nextjs", () => sentry)

const NEGOCIO = "b1000000-0000-4000-8000-000000000001"

describe("Sentry: corpo das rotas de relato e de Mudança", () => {
  beforeEach(() => {
    vi.resetModules()
    sentry.init.mockClear()
    sentry.httpIntegration.mockClear()
  })

  it("o servidor desliga a captura do corpo do relato e do desapego, e só deles", async () => {
    await import("../../../../apps/web/sentry.server.config")
    const options = sentry.httpIntegration.mock.calls.at(-1)?.[0]
    for (const path of [
      `/api/app/negocios/${NEGOCIO}/relatos`,
      `/api/app/negocios/${NEGOCIO}/relatos/`,
      `/api/app/negocios/${NEGOCIO}/relatos?x=1`,
      "/api/app/mercado",
      `/api/app/mercado/${NEGOCIO}`,
    ]) {
      expect(options.ignoreIncomingRequestBody(path)).toBe(true)
    }
    for (const path of [
      "/api/app/negocios",
      `/api/app/negocios/${NEGOCIO}`,
      `/api/app/negocios/${NEGOCIO}/notas`,
      `/api/app/negocios/${NEGOCIO}/relatos/extra`,
      "/api/app/negocios/nao-e-id/relatos",
      "/api/app/mercado-outro",
      `/api/app/mercado/${NEGOCIO}/interesse`,
    ]) {
      expect(options.ignoreIncomingRequestBody(path)).toBe(false)
    }
  })

  it("o evento da rota de relato sai sem o corpo; o de outra rota mantém", () => {
    const comCorpo = (url: string) =>
      scrubEvent({
        request: {
          url,
          data: { categoria: "seguranca", explicacao: "texto livre sobre a pessoa" },
        },
      }) as { request: { data?: unknown } }

    for (const url of [
      `https://example.test/api/app/negocios/${NEGOCIO}/relatos`,
      "https://example.test/api/app/mercado",
      `https://example.test/api/app/mercado/${NEGOCIO}?x=1`,
    ]) {
      const limpo = comCorpo(url)
      expect(limpo.request.data).toBeUndefined()
      expect(JSON.stringify(limpo)).not.toContain("texto livre")
    }
    expect(
      comCorpo(`https://example.test/api/app/negocios/${NEGOCIO}/notas`).request.data,
    ).toBeDefined()
  })
})
