import { describe, expect, it } from "vitest"
import { totp } from "../e2e/support/operador-mfa"

describe("TOTP RFC 6238", () => {
  it("calcula o vetor SHA1 em 59 segundos", () => {
    const secret = Buffer.from("12345678901234567890")
    expect(totp(secret, 59000, 8)).toBe("94287082")
    expect(totp(secret, 59000, 6)).toBe("287082")
  })
})
