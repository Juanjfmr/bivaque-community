import { describe, expect, it } from "vitest"
import {
  emailFuncional,
  gerarCodigo,
  hashCodigo,
  hashEmail,
} from "../../apps/web/lib/onboarding/email-funcional"

describe("e-mail funcional", () => {
  it("normaliza e aceita somente os domínios e subdomínios permitidos", () => {
    expect(emailFuncional("  Nome+tag@SUB.FAB.MIL.BR ")).toEqual({
      email: "nome+tag@sub.fab.mil.br",
      aceito: true,
    })
    for (const email of ["a@eb.mil.br", "a@marinha.mil.br"])
      expect(emailFuncional(email)?.aceito).toBe(true)
    for (const email of ["a@xfab.mil.br", "a@fab.mil.br.exemplo.com"])
      expect(emailFuncional(email)?.aceito).toBe(false)
    for (const email of [
      "=?utf-8?q?eu=40evil.com=3e=20?=x@eb.mil.br",
      "a%evil.com@eb.mil.br",
      "a!b@eb.mil.br",
      '"a"@eb.mil.br',
      "a,b@eb.mil.br",
      "a<b@eb.mil.br",
      "a;b@eb.mil.br",
      ".a@eb.mil.br",
      "a.@eb.mil.br",
      "a..b@eb.mil.br",
    ])
      expect(emailFuncional(email)).toBeNull()
    expect(emailFuncional("\u212a@fab.mil.br")).toBeNull()
    for (const email of ["a@b@fab.mil.br", "a@fab.mil.br.", "á@fab.mil.br", "a b@fab.mil.br"])
      expect(emailFuncional(email)).toBeNull()
  })
  it("ignora a tag no endereço e vincula o código à conta", () => {
    expect(hashEmail("nome+tag@fab.mil.br")).toBe(hashEmail("nome@fab.mil.br"))
    expect(hashCodigo("a", "123456")).not.toBe(hashCodigo("b", "123456"))
    expect(gerarCodigo()).toMatch(/^[0-9]{6}$/)
  })
})
