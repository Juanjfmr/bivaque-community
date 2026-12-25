import type { OutboxMessage } from "@bivaque/domain"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { createChannelAdapters } from "web/lib/outbox/adapters"

const aviso: OutboxMessage = {
  id: "1",
  recipient: "operator",
  channel: "email",
  type: "operator_notice",
  payload: {},
  attempts: 0,
  updatedAt: 0,
}
const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }))

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "teste")
  vi.stubEnv("RESEND_FROM_EMAIL", "bivaque@example.invalid")
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => {
  fetchMock.mockClear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it("envia o aviso ao endereço de OPERATOR_NOTICE_EMAIL", async () => {
  vi.stubEnv("OPERATOR_NOTICE_EMAIL", "dono@example.invalid")
  expect((await createChannelAdapters().email.send(aviso)).ok).toBe(true)
  const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1].body))
  expect(body.to).toEqual(["dono@example.invalid"])
  expect(body.text).toContain("/painel")
})

it("sem destinatário configurado, falha sem chamar o provedor", async () => {
  vi.stubEnv("OPERATOR_NOTICE_EMAIL", "")
  expect((await createChannelAdapters().email.send(aviso)).ok).toBe(false)
  expect(fetchMock).not.toHaveBeenCalled()
})
