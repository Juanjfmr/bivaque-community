import { describe, expect, it, vi } from "vitest"

vi.mock("web/lib/logger", () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))

import { ALVOS_DE_DENUNCIA } from "web/app/(admin)/painel/rotulos"
import { resolveTargets } from "web/lib/admin/report-targets"
import { validateReportTarget } from "web/lib/reports/reports"

const OFERTA = "e2000000-0000-4000-8000-000000000001"
const DONO = "10000000-0000-4000-8000-000000000001"

function cliente(falha = false) {
  const linhas: Record<string, unknown[]> = {
    provider_day_offers: [
      {
        id: OFERTA,
        body: "Bolo de pote",
        price_text: "R$ 12",
        created_at: "2026-12-26T12:00:00Z",
        provider_profiles: { display_name: "Doce Aroma", owner_user_id: DONO },
      },
    ],
    profiles: [{ user_id: DONO, display_name: "Member One" }],
  }
  return {
    from: (tabela: string) => ({
      select: () => ({
        in: async () =>
          falha && tabela === "provider_day_offers"
            ? { data: null, error: { message: "boom" } }
            : { data: linhas[tabela] ?? [], error: null },
      }),
    }),
  } as never
}
const ref = { target_type: "provider_day_offer", target_id: OFERTA }

describe("denúncia de 'O que tem hoje'", () => {
  it("o operador vê o texto, o preço, o negócio e quem publicou", async () => {
    expect(ALVOS_DE_DENUNCIA.provider_day_offer).toBe("Aviso de hoje")
    expect((await resolveTargets(cliente(), [ref])).get(OFERTA)).toEqual({
      content: "Bolo de pote\nR$ 12",
      authorId: DONO,
      authorName: "Member One",
      communityName: null,
      contentCreatedAt: "2026-12-26T12:00:00Z",
      detalhes: ["Negócio: Doce Aroma"],
    })
  })

  it("consulta que falha deixa o alvo vazio", async () => {
    expect((await resolveTargets(cliente(true), [ref])).get(OFERTA)?.content).toBeNull()
  })

  it("só se denuncia a que a própria leitura devolve", async () => {
    expect(await validateReportTarget(cliente(), "provider_day_offer", OFERTA)).toBe(true)
    const outra = "e2000000-0000-4000-8000-000000000002"
    expect(await validateReportTarget(cliente(), "provider_day_offer", outra)).toBe(false)
  })
})
