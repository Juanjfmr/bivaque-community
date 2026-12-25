import { beforeEach, describe, expect, it, vi } from "vitest"

const mock = vi.hoisted(() => ({ rpc: vi.fn(), remove: vi.fn(), getUser: vi.fn() }))
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: mock.getUser,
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
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => ({
    rpc: mock.rpc,
    storage: { from: () => ({ remove: mock.remove }) },
  }),
}))

import {
  decideDocumentAction,
  purgeDocumentsAction,
  rejectPendingUserAction,
  reprocessUserAction,
} from "web/app/(admin)/painel/acoes/admissoes"

const ID = "10000000-0000-4000-8000-000000000001"

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-placeholder")
  mock.getUser.mockResolvedValue({ data: { user: { id: ID } } })
  mock.rpc.mockImplementation(async (name: string) => ({
    data: name === "is_current_user_operator" ? true : [],
    error: null,
  }))
  mock.remove.mockResolvedValue({ error: null })
})

describe("admissões do operador", () => {
  it("aprova com identidade da sessão e descarta pela fila durável", async () => {
    mock.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "is_current_user_operator"
          ? true
          : name === "prepare_operator_document_removals"
            ? [{ storage_object_path: "documento.pdf" }]
            : null,
      error: null,
    }))
    expect(await decideDocumentAction(ID, "approved", "", "veteran")).toEqual({ ok: true })
    expect(mock.rpc).toHaveBeenCalledWith("decide_verification_document", {
      p_document_id: ID,
      p_decision: "approved",
      p_eligibility_class: "veteran",
      p_reason: "",
      p_operator_user_id: ID,
    })
    expect(mock.remove).toHaveBeenCalledWith(["documento.pdf"])
    expect(mock.rpc).toHaveBeenCalledWith("complete_verification_document_removal", {
      p_storage_object_path: "documento.pdf",
    })
  })

  it.each([
    () => decideDocumentAction(ID, "approved", "", "veteran"),
    () => decideDocumentAction(ID, "rejected", "Documento ilegível"),
    () => reprocessUserAction(ID),
    () => rejectPendingUserAction(ID, "Encerramento"),
    () => purgeDocumentsAction(),
  ])("recusa não operador antes da ação privilegiada", async (action) => {
    mock.rpc.mockResolvedValue({ data: false, error: null })
    expect(await action()).toEqual({ ok: false, error: "forbidden" })
    expect(mock.rpc.mock.calls.map(([name]) => name)).toEqual(["is_current_user_operator"])
    expect(mock.remove).not.toHaveBeenCalled()
  })

  it.each(["active_federal_military", "veteran", "military_pensioner"])(
    "aprova categoria %s",
    async (category) => {
      expect(await decideDocumentAction(ID, "approved", "", category)).toEqual({ ok: true })
      expect(mock.rpc).toHaveBeenCalledWith(
        "decide_verification_document",
        expect.objectContaining({ p_eligibility_class: category }),
      )
    },
  )

  it.each([undefined, "civil"])("recusa categoria ausente ou inválida", async (category) => {
    expect(await decideDocumentAction(ID, "approved", "", category)).toEqual({
      ok: false,
      error: "eligibility-class-required",
    })
    expect(mock.rpc.mock.calls.some(([name]) => name === "decide_verification_document")).toBe(
      false,
    )
  })

  it("não envia categoria na recusa", async () => {
    expect(await decideDocumentAction(ID, "rejected", "Ilegível", "veteran")).toEqual({ ok: true })
    const call = mock.rpc.mock.calls.find(([name]) => name === "decide_verification_document")
    expect(call?.[1]).not.toHaveProperty("p_eligibility_class")
  })

  it("recusa decisão forjada e recusa sem motivo", async () => {
    expect(await decideDocumentAction(ID, "forged" as "approved", "")).toMatchObject({ ok: false })
    expect(await decideDocumentAction(ID, "rejected", " ")).toMatchObject({ ok: false })
    expect(mock.rpc.mock.calls.every(([name]) => name === "is_current_user_operator")).toBe(true)
  })

  it("mantém remoção pendente sem fingir reverter a decisão", async () => {
    mock.rpc.mockImplementation(async (name: string) => ({
      data: name === "is_current_user_operator" ? true : [{ storage_object_path: "objeto.pdf" }],
      error: null,
    }))
    mock.remove.mockResolvedValue({ error: { message: "storage indispon?vel" } })
    expect(await decideDocumentAction(ID, "rejected", "Ilegível")).toEqual({
      ok: true,
      warning: "purge-pending",
    })
    expect(
      mock.rpc.mock.calls.some(([name]) => name === "complete_verification_document_removal"),
    ).toBe(false)
  })

  it("falha de decisão não dispara descarte", async () => {
    mock.rpc.mockImplementation(async (name: string) => ({
      data: name === "is_current_user_operator" ? true : null,
      error: name === "decide_verification_document" ? { message: "already reviewed" } : null,
    }))
    expect(await decideDocumentAction(ID, "approved", "", "veteran")).toMatchObject({ ok: false })
    expect(mock.remove).not.toHaveBeenCalled()
  })

  it.each([
    { name: "reprocessamento", action: () => reprocessUserAction(ID) },
    { name: "decisão", action: () => decideDocumentAction(ID, "approved", "", "veteran") },
    { name: "recusa", action: () => rejectPendingUserAction(ID, "Motivo sintético") },
  ])("$name mapeia erros por código sem expor a mensagem do banco", async ({ action }) => {
    for (const [code, error] of [
      ["42501", "forbidden"],
      ["02000", "not-found"],
      ["22023", "invalid-input"],
      ["P0001", "unavailable"],
      ["XX000", "unavailable"],
    ]) {
      mock.rpc.mockImplementation(async (name: string) => ({
        data: name === "is_current_user_operator" ? true : null,
        error:
          name === "is_current_user_operator"
            ? null
            : { code, message: "Detalhe interno do Postgres que não pode sair do servidor" },
      }))
      expect(await action()).toEqual({ ok: false, error })
      expect(mock.remove).not.toHaveBeenCalled()
    }
  })
})
