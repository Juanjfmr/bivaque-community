import { describe, expect, it, vi } from "vitest"

vi.mock("web/lib/logger", () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))

import { ALVOS_DE_DENUNCIA } from "web/app/(admin)/painel/rotulos"
import { resolveTargets } from "web/lib/admin/report-targets"

// V1-003 — a fila do operador mostra a nota da vizinhança denunciada: texto, autora (com o
// id para o link de suspensão) e o negócio, inclusive a nota que o autor removeu.
const NOTA = "50000000-0000-4000-8000-0000000000a1"
const NOTA_REMOVIDA = "50000000-0000-4000-8000-0000000000a2"
const AUTORA = "10000000-0000-4000-8000-000000000004"
const NEGOCIO = "30000000-0000-4000-8000-000000000010"

function cliente(linhasDeNota: unknown[], falhaDeNota = false) {
  const consultas: { tabela: string; colunas: string }[] = []
  const from = vi.fn((tabela: string) => ({
    select: (colunas: string) => {
      consultas.push({ tabela, colunas })
      return {
        in: async () => {
          if (tabela === "provider_neighbor_notes")
            return falhaDeNota
              ? { data: null, error: { message: "boom" } }
              : { data: linhasDeNota, error: null }
          if (tabela === "provider_profiles")
            return { data: [{ id: NEGOCIO, display_name: "Marmitas da Ju" }], error: null }
          if (tabela === "profiles")
            return { data: [{ user_id: AUTORA, display_name: "Maria" }], error: null }
          return { data: [], error: null }
        },
      }
    },
  }))
  return { client: { from } as never, consultas }
}

const nota = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  body: "Nota que incomoda.",
  author_user_id: AUTORA,
  provider_id: NEGOCIO,
  created_at: "2026-11-28T15:00:00Z",
  is_deleted: false,
  author_deleted_at: null,
  ...extra,
})

describe("fila do operador: nota da vizinhança", () => {
  it("tem rótulo próprio", () => {
    expect(ALVOS_DE_DENUNCIA["provider_neighbor_note"]).toBe("Nota da vizinhança")
  })

  it("traz texto, autora com id (link de suspensão) e o negócio", async () => {
    const { client, consultas } = cliente([nota(NOTA)])
    const alvos = await resolveTargets(client, [
      { target_type: "provider_neighbor_note", target_id: NOTA },
    ])
    expect(alvos.get(NOTA)).toEqual({
      content: "Nota que incomoda.",
      authorId: AUTORA,
      authorName: "Maria",
      communityName: null,
      contentCreatedAt: "2026-11-28T15:00:00Z",
      detalhes: ["Negócio: Marmitas da Ju"],
    })
    expect(consultas.map((c) => c.tabela)).toContain("provider_neighbor_notes")
  })

  it("a nota removida pelo autor também aparece, dizendo que foi removida", async () => {
    const { client } = cliente([nota(NOTA_REMOVIDA, { author_deleted_at: "2026-11-29T10:00:00Z" })])
    const alvos = await resolveTargets(client, [
      { target_type: "provider_neighbor_note", target_id: NOTA_REMOVIDA },
    ])
    const info = alvos.get(NOTA_REMOVIDA)
    expect(info?.content).toBe("Nota que incomoda.")
    expect(info?.detalhes).toEqual(["Negócio: Marmitas da Ju", "Nota removida pelo autor"])
  })

  it("nota já ocultada pela moderação também aparece, marcada", async () => {
    const { client } = cliente([nota(NOTA, { is_deleted: true })])
    const alvos = await resolveTargets(client, [
      { target_type: "provider_neighbor_note", target_id: NOTA },
    ])
    expect(alvos.get(NOTA)?.detalhes).toContain("Nota já ocultada pela moderação")
  })

  it("consulta que falha deixa o alvo vazio, sem inventar conteúdo", async () => {
    const { client } = cliente([], true)
    const alvos = await resolveTargets(client, [
      { target_type: "provider_neighbor_note", target_id: NOTA },
    ])
    expect(alvos.get(NOTA)?.content).toBeNull()
    expect(alvos.get(NOTA)?.authorId).toBeUndefined()
  })
})
