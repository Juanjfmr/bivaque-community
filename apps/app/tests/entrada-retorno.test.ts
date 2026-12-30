import { describe, expect, it } from "vitest"
import { retornoValido } from "@/src/entrada/retorno"

const ID = "60000000-0000-4000-8000-000000000001"
const CONVITE = "a".repeat(64)

describe("retorno após entrada", () => {
  it.each([
    "/app/grupo/123?aba=1",
    `/groups/${ID}?origem=app`,
    "/painel",
    "/painel?tab=pendentes&q=maria",
    "/painel/membros?q=maria",
    `/painel/membros/${ID}`,
    `/painel/verification/${ID}?aba=1`,
    `/painel/business_suggestion/${ID}?x=1`,
    `/painel/report/${ID}?x=1`,
    `/painel/support/${ID}?x=1`,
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
    `/invite/${CONVITE}`,
    "/app/.. ",
    "/app/voce ",
    "/app/../login",
    "/app/%2e%2e/login",
    "/app//x",
    "/gerir-comunidades?origem=app",
    "/gerir-comunidades/outra",
    "/painelx",
    "/admissions",
    "/painel/x/y",
    "/painel/documento",
    `/painel/documento/${ID}`,
    `/painel/documento/${ID}/outra`,
    "/painel/..",
    "/painel/.",
    "/painel/%2e%2e/reports",
    "/painel/%2f..%2freports",
    "/painel//x",
    "/painel@exemplo.invalid",
    "/painel/report",
    "/painel/report/abc/def",
    "/painel?x=1\\y",
    "/painel\u0000",
    "/painel\t?x=1",
    "",
    null,
  ])("recusa %s", (valor) => {
    expect(retornoValido(valor)).toBeNull()
  })
})
