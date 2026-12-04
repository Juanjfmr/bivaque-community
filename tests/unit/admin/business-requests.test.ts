import { beforeEach, describe, expect, it, vi } from "vitest"

const mock = vi.hoisted(() => ({
  operator: vi.fn(),
  rpc: vi.fn(),
  revalidate: vi.fn(),
  redirect: vi.fn<(url: string) => never>(),
}))

vi.mock("web/lib/admin/operator", () => ({
  requireOperatorId: mock.operator,
  UUID_RE: /^[0-9a-f-]{36}$/i,
}))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => ({ rpc: mock.rpc }),
}))
vi.mock("next/cache", () => ({ revalidatePath: mock.revalidate }))
vi.mock("next/navigation", () => ({ redirect: mock.redirect }))

import { decideBusinessRequest } from "web/app/(admin)/business-requests/actions"

const requestId = "92000000-0000-4000-8000-000000000001"
const operatorId = "10000000-0000-4000-8000-000000000001"

function form(decision: string, confirmed = true) {
  const input = new FormData()
  input.set("decision", decision)
  input.set("p_operator_user_id", "untrusted")
  if (confirmed) input.set("confirmation", "confirmed")
  return input
}

describe("decisão operacional de pedido sobre negócio", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mock.operator.mockResolvedValue(operatorId)
    mock.rpc.mockResolvedValue({ data: true, error: null })
    mock.redirect.mockImplementation(() => {
      throw new Error("navigation")
    })
  })

  it("não executa a RPC quando o servidor recusa a sessão", async () => {
    mock.operator.mockResolvedValue(null)
    expect(await decideBusinessRequest(requestId, "", form("remove"))).toMatch(/permissão/)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("exige decisão válida e confirmação antes da remoção", async () => {
    expect(await decideBusinessRequest(requestId, "", form("remove", false))).toMatch(/Confira/)
    expect(await decideBusinessRequest(requestId, "", form("unknown"))).toMatch(/Confira/)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("encaminha usando a identidade autenticada e confirma a decisão na fila", async () => {
    await expect(decideBusinessRequest(requestId, "", form("verify"))).rejects.toThrow("navigation")
    expect(mock.rpc).toHaveBeenCalledWith("decide_provider_business_request", {
      p_operator_user_id: operatorId,
      p_request_id: requestId,
      p_decision: "verify",
    })
    expect(mock.redirect).toHaveBeenCalledWith(
      "/business-requests?estado=verifying&decisao=registrada",
    )
  })

  it("distingue falha de banco de conflito sem propagar o erro recebido", async () => {
    mock.rpc.mockResolvedValueOnce({ data: null, error: { message: "internal details" } })
    expect(await decideBusinessRequest(requestId, "", form("remove"))).toMatch(/Tente novamente/)
    mock.rpc.mockResolvedValueOnce({ data: false, error: null })
    expect(await decideBusinessRequest(requestId, "", form("remove"))).toMatch(/O pedido mudou/)
    expect(mock.revalidate).not.toHaveBeenCalled()
  })
})
