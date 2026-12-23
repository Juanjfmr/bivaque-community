import { describe, expect, it, vi } from "vitest"
import {
  createReport,
  isReportTargetType,
  REPORT_TARGET_TYPES,
  TARGET_PRESENTATION,
  validateReportTarget,
} from "web/lib/reports/reports"

const ANUNCIO = "e1000000-0000-4000-8000-000000000001"

function alvoVisivel(visivel: boolean, colunas: string[] = [], tabelas: string[] = []) {
  return {
    from: vi.fn((tabela: string) => {
      tabelas.push(tabela)
      if (tabela === "listings") {
        return {
          select: (lista: string) => {
            colunas.push(lista)
            return {
              in: async () => ({
                data: visivel ? [{ id: ANUNCIO, title: "Bicicleta aro 29" }] : [],
                error: null,
              }),
            }
          },
        }
      }
      throw new Error(`Tabela inesperada: ${tabela}`)
    }),
  } as never
}

describe("denúncia de anúncio — alvo listing", () => {
  it("listing entra nos tipos denunciáveis e tem apresentação própria", () => {
    expect(isReportTargetType("listing")).toBe(true)
    expect(REPORT_TARGET_TYPES).toContain("listing")
    expect(TARGET_PRESENTATION.listing).toEqual({
      title: "Denunciar anúncio",
      question: "este anúncio",
    })
  })

  it("valida a leitura do anúncio só por id e título, sem autor nem endereço", async () => {
    const colunas: string[] = []
    const tabelas: string[] = []
    const supabase = alvoVisivel(true, colunas, tabelas)
    expect(await validateReportTarget(supabase, "listing", ANUNCIO)).toBe(true)
    expect(tabelas).toEqual(["listings"])
    expect(colunas).toEqual(["id, title"])
    expect(colunas.join()).not.toMatch(/owner|address|cep|latitude|longitude/)
  })

  it("anúncio não visível pela RLS não é denunciável", async () => {
    expect(await validateReportTarget(alvoVisivel(false), "listing", ANUNCIO)).toBe(false)
  })

  it("persiste a denúncia do anúncio visível com o motivo composto", async () => {
    const gravacoes: unknown[] = []
    const supabase = {
      auth: { getUser: async () => ({ data: { user: { id: "reporter-1" } } }) },
      from: vi.fn((tabela: string) => {
        if (tabela === "listings") {
          return {
            select: () => ({
              in: async () => ({
                data: [{ id: ANUNCIO, title: "Bicicleta aro 29" }],
                error: null,
              }),
            }),
          }
        }
        return {
          insert: (valores: unknown) => {
            gravacoes.push(valores)
            return {
              select: () => ({
                single: async () => ({ data: { id: "report-novo" }, error: null }),
              }),
            }
          },
        }
      }),
    }
    const resultado = await createReport(supabase as never, {
      targetType: "listing",
      targetId: ANUNCIO,
      reason: "spam",
      explanation: "Anúncio repetido",
    })
    expect(resultado).toEqual({ ok: true, reportId: "report-novo" })
    expect(gravacoes).toEqual([
      { target_type: "listing", target_id: ANUNCIO, reason: "Spam: Anúncio repetido" },
    ])
  })

  it("o próprio anúncio devolve proprio-conteudo, não falha genérica", async () => {
    const supabase = {
      auth: { getUser: async () => ({ data: { user: { id: "reporter-1" } } }) },
      from: vi.fn((tabela: string) => {
        if (tabela === "listings") {
          return {
            select: () => ({
              in: async () => ({
                data: [{ id: ANUNCIO, title: "Bicicleta aro 29" }],
                error: null,
              }),
            }),
          }
        }
        return {
          insert: () => ({
            select: () => ({
              single: async () => ({
                data: null,
                error: { code: "P0001", message: "cannot report your own content" },
              }),
            }),
          }),
        }
      }),
    }
    const resultado = await createReport(supabase as never, {
      targetType: "listing",
      targetId: ANUNCIO,
      reason: "spam",
      explanation: "",
    })
    expect(resultado).toEqual({ ok: false, error: "proprio-conteudo" })
  })
})
