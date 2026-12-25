import { beforeEach, describe, expect, it, vi } from "vitest"
import { buscarMembros, carregarFila, carregarHistorico, lerFicha } from "web/lib/admin/painel"

const rpc = vi.fn()
const operador = vi.fn()

vi.mock("web/lib/supabase/server", () => ({ createServerClient: () => ({ rpc }) }))
vi.mock("web/lib/admin/operator", () => ({
  UUID_RE: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  requireOperatorId: () => operador(),
}))

const ID = "10000000-0000-4000-8000-000000000001"

describe("leituras do painel", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ data: [], error: null })
    operador.mockReset().mockResolvedValue(ID)
  })

  it("sem operador com segundo fator não consulta nada", async () => {
    // O resolvedor devolve null para anônimo, membro comum e operador em aal1.
    operador.mockResolvedValue(null)
    for (const resposta of [
      await carregarFila(),
      await carregarHistorico([ID]),
      await buscarMembros("maria"),
      await lerFicha(ID),
    ]) {
      expect(resposta).toEqual({ ok: false, error: "forbidden" })
    }
    expect(rpc).not.toHaveBeenCalled()
  })

  it("recusa entrada inválida antes do banco", async () => {
    expect(await buscarMembros("ab")).toEqual({ ok: false, error: "invalid-input" })
    expect(await lerFicha("x")).toEqual({ ok: false, error: "invalid-input" })
    expect(await carregarHistorico([])).toEqual({ ok: false, error: "invalid-input" })
    expect(rpc).not.toHaveBeenCalled()
  })

  it("converte a fila e informa o total", async () => {
    rpc.mockResolvedValue({
      data: [{ kind: "report", id: ID, created_at: "a", due_at: "b", member_id: null, total: 3 }],
      error: null,
    })
    const fila = await carregarFila()
    expect(fila).toMatchObject({ ok: true, data: { total: 3, items: [{ dueAt: "b" }] } })
    expect(rpc).toHaveBeenCalledWith("operator_queue", {
      p_operator_id: ID,
      p_limit: 100,
      p_offset: 0,
    })
  })

  it("erro do banco não vira fila vazia", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000" } })
    expect(await carregarFila()).toEqual({ ok: false, error: "unavailable" })
    rpc.mockResolvedValue({ data: null, error: null })
    expect(await lerFicha(ID)).toEqual({ ok: false, error: "not-found" })
  })
})
