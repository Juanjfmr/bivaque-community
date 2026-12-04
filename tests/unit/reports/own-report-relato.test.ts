import { describe, expect, it, vi } from "vitest"

import {
  getOwnReport,
  isOwnReportTargetType,
  isReportTargetType,
  listOwnReports,
  OWN_REPORT_TARGET_TYPES,
  REPORT_TARGET_TYPES,
} from "web/lib/reports/reports"

// V1-005 — "Minhas denúncias" mostra o relato sobre um negócio como "Negócio", com o nome do
// negócio e o link da ficha, e não como "Conteúdo". O relato continua fora da criação pela
// denúncia comum (nasce pela rota própria, com categoria).
const NEGOCIO = "30000000-0000-4000-8000-000000000010"
const OUTRO = "30000000-0000-4000-8000-000000000011"

function relato(id: string, alvo: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    target_type: "provider_profile",
    target_id: alvo,
    reason: "Assédio: abordagem insistente",
    status: "open",
    created_at: "2026-12-03T12:00:00Z",
    resolved_at: null,
    ...extra,
  }
}

function cliente(linhas: unknown[], negocios: unknown[]) {
  const tabelas: string[] = []
  const from = vi.fn((tabela: string) => {
    tabelas.push(tabela)
    const consulta: Record<string, unknown> = {}
    for (const metodo of ["select", "order", "limit", "lt", "eq"]) consulta[metodo] = () => consulta
    consulta["in"] = async () => ({
      data: tabela === "provider_profiles" ? negocios : [],
      error: null,
    })
    consulta["maybeSingle"] = async () => ({ data: linhas[0] ?? null, error: null })
    // biome-ignore lint/suspicious/noThenProperty: builder awaitable do Supabase
    Object.defineProperty(consulta, "then", {
      value: (resolve: (valor: unknown) => unknown) =>
        Promise.resolve(resolve({ data: linhas, error: null })),
    })
    return consulta
  })
  return { client: { from } as never, tabelas }
}

describe("relato de negócio em Minhas denúncias", () => {
  it("o rótulo é Negócio, com o nome e o link da ficha", async () => {
    const { client } = cliente(
      [relato("a7000000-0000-4000-8000-000000000001", NEGOCIO)],
      [{ id: NEGOCIO, display_name: "Marmitas da Ju" }],
    )
    const pagina = await listOwnReports(client)
    expect(pagina.denuncias).toHaveLength(1)
    expect(pagina.denuncias[0]).toMatchObject({
      targetType: "provider_profile",
      targetLabel: "Negócio",
      targetPreview: "Marmitas da Ju",
      targetHref: `/app/negocio/${NEGOCIO}`,
      status: "open",
    })
    expect(pagina.denuncias[0]?.targetLabel).not.toBe("Conteúdo")
  })

  it("negócio que a pessoa já não enxerga volta sem prévia, mas continua 'Negócio'", async () => {
    const { client } = cliente([relato("a7000000-0000-4000-8000-000000000002", OUTRO)], [])
    const [denuncia] = (await listOwnReports(client)).denuncias
    expect(denuncia).toMatchObject({ targetLabel: "Negócio", targetPreview: null })
  })

  it("o detalhe de uma denúncia própria também reconhece o negócio", async () => {
    const { client } = cliente(
      [relato("a7000000-0000-4000-8000-000000000003", NEGOCIO)],
      [{ id: NEGOCIO, display_name: "Marmitas da Ju" }],
    )
    const denuncia = await getOwnReport(client, "a7000000-0000-4000-8000-000000000003")
    expect(denuncia).toMatchObject({ targetLabel: "Negócio", targetPreview: "Marmitas da Ju" })
  })

  it("outro tipo desconhecido continua como Conteúdo", async () => {
    const { client } = cliente(
      [relato("a7000000-0000-4000-8000-000000000004", NEGOCIO, { target_type: "profile" })],
      [],
    )
    const [denuncia] = (await listOwnReports(client)).denuncias
    expect(denuncia?.targetLabel).toBe("Conteúdo")
  })

  it("a criação pela denúncia comum continua sem o negócio: só leitura o reconhece", () => {
    expect(isReportTargetType("provider_profile")).toBe(false)
    expect(isOwnReportTargetType("provider_profile")).toBe(true)
    expect(REPORT_TARGET_TYPES).not.toContain("provider_profile")
    expect(OWN_REPORT_TARGET_TYPES).toContain("provider_profile")
  })
})
