import { beforeEach, describe, expect, it, vi } from "vitest"

const rpc = vi.fn()

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-real-ip": "203.0.113.9" }),
}))
vi.mock("web/lib/supabase/server", () => ({ createServerClient: () => ({ rpc }) }))

import { pedirRemocao } from "web/app/(public)/remover-negocio/actions"

const INICIAL = { enviado: false, mensagem: "" }

function pedido(campos: Record<string, string> = {}) {
  const form = new FormData()
  const valores = { negocio: "Padaria Sintética", telefone: "(92) 95555-0001", ...campos }
  for (const [campo, valor] of Object.entries(valores)) form.set(campo, valor)
  return pedirRemocao(INICIAL, form)
}

describe("pedido público de remoção", () => {
  beforeEach(() => {
    rpc.mockReset()
    rpc.mockImplementation(async (nome: string) =>
      nome === "support_guest_attempt" ? { data: true, error: null } : { data: null, error: null },
    )
  })

  it("envia o telefone em E.164 depois do limitador", async () => {
    await expect(pedido()).resolves.toEqual({ enviado: true, mensagem: "" })
    expect(rpc.mock.calls.map((chamada) => chamada[0])).toEqual([
      "support_guest_attempt",
      "submit_guest_business_removal",
    ])
    expect(rpc.mock.calls[1]?.[1]).toMatchObject({ p_phone: "+5592955550001", p_note: null })
  })

  it("não grava quando o limitador recusa", async () => {
    rpc.mockResolvedValueOnce({ data: false, error: null })
    await expect(pedido()).resolves.toMatchObject({ enviado: false })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it("fecha quando o limitador falha", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000" } })
    await expect(pedido()).resolves.toMatchObject({ enviado: false })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it.each([{ telefone: "123" }, { negocio: "" }, { mensagem: "x".repeat(501) }])(
    "recusa dado inválido sem tocar o banco: %o",
    async (campos) => {
      await expect(pedido(campos)).resolves.toMatchObject({ enviado: false })
      expect(rpc).not.toHaveBeenCalled()
    },
  )

  it("robô no campo escondido recebe sucesso e nada é gravado", async () => {
    await expect(pedido({ site: "spam" })).resolves.toMatchObject({ enviado: true })
    expect(rpc).not.toHaveBeenCalled()
  })
})
