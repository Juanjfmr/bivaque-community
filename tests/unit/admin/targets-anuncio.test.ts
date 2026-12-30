import { describe, expect, it, vi } from "vitest"

vi.mock("web/lib/logger", () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))

import { ALVOS_DE_DENUNCIA } from "web/app/(admin)/painel/rotulos"
import { resolveTargets } from "web/lib/admin/report-targets"

const ANUNCIO = "e1000000-0000-4000-8000-000000000001"
const DONO = "10000000-0000-4000-8000-000000000001"
const COMUNIDADE = "70000000-0000-4000-8000-000000000001"

const anuncio = (extra: Record<string, unknown> = {}) => ({
  id: ANUNCIO,
  title: "Bicicleta aro 29",
  owner_user_id: DONO,
  community_id: null,
  created_at: "2026-12-23T12:00:00Z",
  ...extra,
})

function cliente(linhas: unknown[], falha = false) {
  const consultas: { tabela: string; colunas: string }[] = []
  const from = vi.fn((tabela: string) => ({
    select: (colunas: string) => {
      consultas.push({ tabela, colunas })
      return {
        in: async () => {
          if (tabela === "listings")
            return falha
              ? { data: null, error: { message: "boom" } }
              : { data: linhas, error: null }
          if (tabela === "profiles")
            return { data: [{ user_id: DONO, display_name: "Member One" }], error: null }
          if (tabela === "communities")
            return { data: [{ id: COMUNIDADE, name: "Vila Ajuricaba" }], error: null }
          return { data: [], error: null }
        },
      }
    },
  }))
  return { client: { from } as never, consultas }
}

describe("fila do operador: anúncio denunciado", () => {
  it("tem rótulo próprio", () => {
    expect(ALVOS_DE_DENUNCIA.listing).toBe("Anúncio")
  })

  it("mostra título, dono e data sem expor endereço nem coordenada", async () => {
    const { client, consultas } = cliente([anuncio()])
    const alvos = await resolveTargets(client, [{ target_type: "listing", target_id: ANUNCIO }])
    expect(alvos.get(ANUNCIO)).toEqual({
      content: "Bicicleta aro 29",
      authorId: DONO,
      authorName: "Member One",
      communityName: null,
      contentCreatedAt: "2026-12-23T12:00:00Z",
    })
    const daLista = consultas.filter((c) => c.tabela === "listings")
    expect(daLista).toHaveLength(1)
    expect(daLista[0]?.colunas).toBe("id, title, owner_user_id, community_id, created_at")
    expect(daLista[0]?.colunas).not.toMatch(/address|cep|latitude|longitude|neighborhood/)
  })

  it("anúncio de comunidade traz o nome da comunidade", async () => {
    const { client } = cliente([anuncio({ community_id: COMUNIDADE })])
    const alvos = await resolveTargets(client, [{ target_type: "listing", target_id: ANUNCIO }])
    expect(alvos.get(ANUNCIO)?.communityName).toBe("Vila Ajuricaba")
  })

  it("consulta que falha deixa o alvo vazio, sem inventar conteúdo", async () => {
    const { client } = cliente([], true)
    const alvos = await resolveTargets(client, [{ target_type: "listing", target_id: ANUNCIO }])
    expect(alvos.get(ANUNCIO)?.content).toBeNull()
    expect(alvos.get(ANUNCIO)?.authorId).toBeUndefined()
  })
})
