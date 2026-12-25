import { beforeEach, expect, it, vi } from "vitest"

const mock = vi.hoisted(() => ({ user: vi.fn(), aal: vi.fn(), factors: vi.fn(), rpc: vi.fn() }))
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: mock.user,
      mfa: { getAuthenticatorAssuranceLevel: mock.aal, listFactors: mock.factors },
    },
  }),
}))
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [] }) }))

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({ createServerClient: () => ({ rpc: mock.rpc }) }))

import {
  decideDocumentAction,
  purgeDocumentsAction,
  rejectPendingUserAction,
  reprocessUserAction,
} from "web/app/(admin)/painel/acoes/admissoes"
import { decideBusinessRequest } from "web/app/(admin)/painel/acoes/negocio"
import {
  applyCorrectionAction,
  rejectCorrectionAction,
} from "web/app/(admin)/painel/acoes/guia-correcao"
import { resolveReport } from "web/app/(admin)/painel/acoes/denuncias"
import { endSuspensionAction, suspendAccountAction } from "web/app/(admin)/painel/acoes/suspensao"
import { requireOperatorId, requireOperatorPendingMfa } from "web/lib/admin/operator"

const client = { rpc: mock.rpc } as unknown as Parameters<typeof requireOperatorId>[0]
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-placeholder")
  mock.user.mockResolvedValue({ data: { user: { id: "operator" } }, error: null })
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal2" }, error: null })
  mock.rpc.mockResolvedValue({ data: true, error: null })
  mock.factors.mockResolvedValue({ data: { totp: [] }, error: null })
})
it("autoriza operador aal2", async () => {
  expect(await requireOperatorId(client)).toBe("operator")
  expect(mock.rpc).toHaveBeenCalledWith("is_current_user_operator", { p_user_id: "operator" })
})
it.each(["aal1", null, undefined])(
  "recusa nível %s antes de consultar privilégio",
  async (level) => {
    mock.aal.mockResolvedValue({ data: { currentLevel: level }, error: null })
    expect(await requireOperatorId(client)).toBeNull()
    expect(mock.rpc).not.toHaveBeenCalled()
  },
)
it("recusa erro de MFA mesmo com data aal2", async () => {
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal2" }, error: { message: "failed" } })
  expect(await requireOperatorId(client)).toBeNull()
  expect(mock.rpc).not.toHaveBeenCalled()
})
it("recusa exceção de MFA sem propagá-la", async () => {
  mock.aal.mockRejectedValue(new Error("sensitive response"))
  expect(await requireOperatorId(client)).toBeNull()
})
it.each([false, null])("recusa não operador %s", async (operator) => {
  mock.rpc.mockResolvedValue({ data: operator, error: null })
  expect(await requireOperatorId(client)).toBeNull()
})
it("recusa erro do vínculo", async () => {
  mock.rpc.mockResolvedValue({ data: true, error: { message: "failed" } })
  expect(await requireOperatorId(client)).toBeNull()
})
it("recusa erro de autenticação antes de MFA", async () => {
  mock.user.mockResolvedValue({ data: { user: null }, error: { message: "invalid" } })
  expect(await requireOperatorId(client)).toBeNull()
  expect(mock.aal).not.toHaveBeenCalled()
})
it("pendência sem fator libera somente cadastro", async () => {
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal1" }, error: null })
  expect(await requireOperatorPendingMfa(client)).toEqual({
    factorId: null,
    startedFactorId: null,
  })
  expect(await requireOperatorId(client)).toBeNull()
})
it("pendência seleciona somente TOTP verificado", async () => {
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal1" }, error: null })
  mock.factors.mockResolvedValue({
    data: {
      totp: [
        { id: "pending", status: "unverified" },
        { id: "verified", status: "verified" },
      ],
    },
    error: null,
  })
  expect(await requireOperatorPendingMfa(client)).toEqual({
    factorId: "verified",
    startedFactorId: null,
  })
})
it("cadastro começado volta como começado, nunca como verificado", async () => {
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal1" }, error: null })
  mock.factors.mockResolvedValue({
    data: {
      totp: [],
      all: [
        { id: "chave-de-acesso", factor_type: "webauthn", status: "unverified" },
        { id: "comecado", factor_type: "totp", status: "unverified" },
      ],
    },
    error: null,
  })
  expect(await requireOperatorPendingMfa(client)).toEqual({
    factorId: null,
    startedFactorId: "comecado",
  })
  expect(await requireOperatorId(client)).toBeNull()
})
it("fator verificado vence um cadastro começado", async () => {
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal1" }, error: null })
  mock.factors.mockResolvedValue({
    data: {
      totp: [{ id: "verified", factor_type: "totp", status: "verified" }],
      all: [
        { id: "comecado", factor_type: "totp", status: "unverified" },
        { id: "verified", factor_type: "totp", status: "verified" },
      ],
    },
    error: null,
  })
  expect(await requireOperatorPendingMfa(client)).toEqual({
    factorId: "verified",
    startedFactorId: null,
  })
})
it("falha ao listar fatores não vira cadastro novo", async () => {
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal1" }, error: null })
  mock.factors.mockResolvedValue({ data: null, error: { message: "failed" } })
  expect(await requireOperatorPendingMfa(client)).toBeNull()
})
it("membro comum não entra no cadastro MFA do painel", async () => {
  mock.rpc.mockResolvedValue({ data: false, error: null })
  expect(await requireOperatorPendingMfa(client)).toBeNull()
  expect(mock.factors).not.toHaveBeenCalled()
})

it("aal1 bloqueia ações antes de qualquer RPC operacional", async () => {
  mock.aal.mockResolvedValue({ data: { currentLevel: "aal1" }, error: null })
  const id = "92000000-0000-4000-8000-000000000001"
  for (const result of await Promise.all([
    decideDocumentAction(id, "approved", ""),
    reprocessUserAction(id),
    rejectPendingUserAction(id, "Regra"),
    purgeDocumentsAction(),
    resolveReport(id, "hide", "Regra"),
    suspendAccountAction(id, "Regra", 7),
    endSuspensionAction(id, "Regra"),
  ]))
    expect(result).toMatchObject({ ok: false, error: "forbidden" })
  const form = new FormData()
  form.set("requestId", id)
  form.set("note", "Regra")
  form.set("decision", "verify")
  const previous = { status: "idle" as const, message: "" }
  expect(await applyCorrectionAction(previous, form)).toMatchObject({ status: "forbidden" })
  expect(await rejectCorrectionAction(previous, form)).toMatchObject({ status: "forbidden" })
  expect(await decideBusinessRequest(id, "", form)).toMatch(/permissão/)
  expect(mock.rpc).not.toHaveBeenCalled()
})
