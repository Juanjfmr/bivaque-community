import { describe, expect, it } from "vitest"
import { retornoValido } from "@/src/entrada/retorno"

const ID = "60000000-0000-4000-8000-000000000001"
const CONVITE = "a".repeat(64)

describe("retorno após entrada", () => {
  it.each([
    "/app/grupo/123?aba=1",
    `/groups/${ID}?origem=app`,
    `/invite/${CONVITE}`,
    "/admissions?tab=pendentes&q=maria",
    "/arrivals?uf=SP",
    "/business-requests?estado=aberto",
    "/business-suggestions?pagina=2",
    "/guide-queue?q=guia",
    "/operator-actions?pagina=3",
    "/reports?estado=aberto",
    "/suspensions?membro=abc",
    "/support-tickets?fila=abertos",
    `/admissions/${ID}?aba=1`,
    `/admissions/document/${ID}?x=1`,
    `/business-suggestions/${ID}?x=1`,
    `/reports/${ID}?x=1`,
    `/support-tickets/${ID}?x=1`,
  ])("aceita %s", (valor) => {
    expect(retornoValido(valor)).toBe(valor)
  })
  it.each([
    "https://x",
    "//x",
    "/\\x",
    "javascript:alert(1)",
    "/login",
    "/groups/123",
    `/groups/${ID}/editar`,
    `/invite/${CONVITE}?redirect=https://x`,
    "/app/../login",
    "/app/%2e%2e/login",
    "/app//x",
    "/gerir-comunidades?origem=app",
    "/gerir-comunidades/outra",
    "/admissionsx",
    "/admissions/x/y",
    "/admissions/document",
    `/admissions/document/${ID}/outra`,
    "/admissions/..",
    "/admissions/.",
    "/admissions/%2e%2e/reports",
    "/admissions/%2f..%2freports",
    "/admissions//x",
    "/admissions@exemplo.invalid",
    "/ADMISSIONS",
    "/reports/abc/def",
    "/admissions?x=1\\y",
    "/admissions\u0000",
    "/admissions\t?x=1",
    "",
    null,
  ])("recusa %s", (valor) => {
    expect(retornoValido(valor)).toBeNull()
  })
})
