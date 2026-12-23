import { describe, expect, it } from "vitest"
import { DEFAULT_NEXT, sanitizeAppReturn, sanitizeNext } from "web/lib/security/sanitize-next"

describe("sanitizeNext", () => {
  describe("positives", () => {
    it.each([
      ["/"],
      ["/community"],
      ["/groups/abc?tab=feed"],
      ["/events/1#top"],
      ["/community/posts/123?from=feed#comments"],
    ])("keeps %s as an internal path", (input) => {
      expect(sanitizeNext(input)).toBe(input)
    })
  })

  describe("negatives — fall back to /", () => {
    it.each([
      ["https://exemplo.invalid"],
      ["//exemplo.invalid"],
      ["/\\exemplo.invalid"],
      ["javascript:alert(1)"],
      ["http:/exemplo.invalid"],
      ["data:text/html,<script>alert(1)</script>"],
      ["file:///etc/passwd"],
      ["//attacker.example/path"],
      ["https://example.com/"],
      [" http://example.com"],
    ])("rejects %s", (input) => {
      expect(sanitizeNext(input)).toBe(DEFAULT_NEXT)
    })

    // O parser de URL do navegador e do Node remove TAB, LF e CR antes de
    // resolver: "/\t/host" vira "//host", um destino de outro domínio. O
    // filtro precisa recusar o caractere de controle, não só a barra dupla.
    it.each([
      ["/\t/exemplo.invalid/pescar"],
      ["/\n/exemplo.invalid"],
      ["/\r/exemplo.invalid"],
      ["/\t\\exemplo.invalid"],
      ["/community\u0000"],
      ["/community\u007f"],
    ])("rejects control characters in %j", (input) => {
      expect(sanitizeNext(input)).toBe(DEFAULT_NEXT)
    })

    it.each([[null], [undefined], [""]])("rejects %s", (input) => {
      expect(sanitizeNext(input as unknown as string)).toBe(DEFAULT_NEXT)
    })

    it("does not throw on non-string inputs", () => {
      expect(sanitizeNext(123 as unknown as string)).toBe(DEFAULT_NEXT)
      expect(sanitizeNext({} as unknown as string)).toBe(DEFAULT_NEXT)
      expect(sanitizeNext([] as unknown as string)).toBe(DEFAULT_NEXT)
    })
  })
})

describe("sanitizeAppReturn", () => {
  const ID = "60000000-0000-4000-8000-000000000001"
  const CONVITE = "a".repeat(64)

  it.each([
    "/app/negocios?busca=bolo#lista",
    "/admissions?tab=pendentes",
    `/admissions/${ID}?aba=1`,
    `/admissions/document/${ID}?x=1`,
    `/reports/${ID}?estado=aberto`,
    `/support-tickets/${ID}?x=1`,
    `/business-suggestions/${ID}?x=1`,
    `/invite/${CONVITE}`,
    `/groups/${ID}?origem=app`,
  ])("aceita %s quando é retorno interno da entrada", (input) => {
    expect(sanitizeAppReturn(input)).toBe(input)
  })

  it.each([
    "https://exemplo.invalid/admissions",
    "//exemplo.invalid/admissions",
    "/\\admissions",
    "/admissionsx",
    "/admissions/%2e%2e/reports",
    "/admissions//x",
    "/login",
    "/app/../login",
    "/app//x",
    "/admissions\u0000",
    `/invite/${CONVITE}?x=1`,
    "",
    null,
  ])("recusa %s", (input) => {
    expect(sanitizeAppReturn(input)).toBeNull()
  })
})
