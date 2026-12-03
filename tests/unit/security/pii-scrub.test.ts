import { scrubCredentialUrls, scrubEvent, scrubPii } from "@bivaque/domain"
import { describe, expect, it } from "vitest"

describe("PII scrubbing (D1 Task 6)", () => {
  it("redacts a masked CPF", () => {
    expect(scrubPii("CPF 529.982.247-25 vazou")).toBe("CPF [redacted] vazou")
  })

  it("redacts an email", () => {
    expect(scrubPii("fale com maria@example.com")).toBe("fale com [redacted]")
  })

  it("redacts a JWT", () => {
    const token = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig-signature-value"
    expect(scrubPii(`token ${token}`)).toBe("token [redacted]")
  })

  it("redacts an authorization header", () => {
    expect(scrubPii("Authorization: Bearer secret-token-123")).toBe("Authorization: [redacted]")
  })

  it("redacts whole user-content fields, not just patterns", () => {
    const event = scrubEvent({
      message: "post content with a CPF 529.982.247-25 inside",
      request: {
        headers: { authorization: "Bearer abc" },
        url: "https://x.test/a?cpf=529.982.247-25",
      },
    }) as { message: string; request: { headers: { authorization: string }; url: string } }

    expect(event.message).toBe("[redacted]")
    expect(event.request.headers.authorization).toBe("[redacted]")
    expect(event.request.url).not.toContain("529.982.247-25")
  })

  it("recurses through arrays and leaves scalars untouched", () => {
    const event = scrubEvent({ tags: ["a@b.com", 42, true] }) as { tags: unknown[] }
    expect(event.tags).toEqual(["[redacted]", 42, true])
  })
  it("protege credenciais e limita a redação de code às rotas previstas", () => {
    const input = {
      nested: [
        {
          access_token: "access-secret",
          refresh_token: "refresh-secret",
          provider_token: "provider-secret",
          provider_refresh_token: "provider-refresh-secret",
          auth_code: "auth-secret",
          code_verifier: "verifier-secret",
          code: "erro-comum",
        },
      ],
      urls: [
        "bivaque://auth-callback?code=callback-secret&state=ok",
        "https://example.test/auth/callback?code=auth-callback-secret&state=ok",
        "https://example.test/api/app/sessao/token?code=session-secret&refresh_token=url-secret",
        "https://example.test/outro?code=nao-apagar",
        "https://example.test/outro?code=erro-comum",
      ],
    }
    const result = JSON.stringify(scrubEvent(input))
    for (const secret of [
      "access-secret",
      "refresh-secret",
      "provider-secret",
      "provider-refresh-secret",
      "auth-secret",
      "verifier-secret",
      "callback-secret",
      "auth-callback-secret",
      "session-secret",
      "url-secret",
    ])
      expect(result).not.toContain(secret)
    expect(result).toContain("erro-comum")
    expect(result).toContain("nao-apagar")
    expect(result).toContain("state=ok")
  })

  it("remove corpos sensíveis e preserva corpos de outras rotas", () => {
    for (const path of [
      "/api/app/sessao/renovar",
      "/api/app/entry/otp/verify",
      "/api/app/voce/sair",
    ]) {
      expect(
        scrubEvent({
          url: `https://example.test${path}`,
          data: { code: "segredo" },
          body: "segredo",
        }),
      ).toEqual({ url: `https://example.test${path}` })
    }
    expect(scrubEvent({ url: "https://example.test/api/outro", data: { code: "erro" } })).toEqual({
      url: "https://example.test/api/outro",
      data: { code: "erro" },
    })
  })
})

describe("tokens no fragmento da URL", () => {
  it("apaga access_token e refresh_token depois do #", () => {
    const saida = scrubCredentialUrls(
      "bivaque://auth-callback#access_token=aaa.bbb.ccc&refresh_token=r0&expires_in=3600",
    )
    expect(saida).not.toContain("aaa.bbb.ccc")
    expect(saida).not.toContain("r0&")
    expect(saida).toContain("expires_in=3600")
  })

  // V1-004: o token do link da indicação (32 bytes em hex) é credencial, no caminho e na busca.
  it("esconde o token da indicação no caminho da API e no ?indicacao= do link", () => {
    const token = "ab".repeat(32)
    const texto = `POST /api/app/indicacoes-profissionais/${token} falhou; abriu /app/entrar?indicacao=${token}&x=1`
    const limpo = scrubPii(texto)
    expect(limpo).not.toContain(token)
    expect(limpo).toContain("/api/app/indicacoes-profissionais/[redacted]")
    expect(limpo).toContain("indicacao=[redacted]")
    expect(limpo).toContain("x=1")
    const evento = scrubEvent({
      request: { url: `https://x.test/app/entrar?indicacao=${token}` },
      breadcrumbs: [{ data: { url: `/api/app/indicacoes-profissionais/${token.toUpperCase()}` } }],
    })
    expect(JSON.stringify(evento)).not.toContain(token)
    expect(JSON.stringify(evento).toLowerCase()).not.toContain(token)
  })

  it("não redige outros caminhos nem hexadecimais curtos", () => {
    expect(scrubPii("/api/app/negocios/abc/notas")).toBe("/api/app/negocios/abc/notas")
    expect(scrubPii("/api/app/indicacoes-profissionais/minhas")).toBe(
      "/api/app/indicacoes-profissionais/minhas",
    )
  })

  it("descarta o corpo das requisições da indicação e do pedido de assumir", () => {
    for (const url of [
      "https://x.test/api/app/indicacoes-profissionais",
      `https://x.test/api/app/indicacoes-profissionais/${"ab".repeat(32)}`,
      "https://x.test/api/app/negocios/30000000-0000-4000-8000-0000000000c1/assumir",
    ]) {
      const evento = scrubEvent({ request: { url, data: { telefone: "92999990001" }, body: "x" } })
      const request = (evento as { request: Record<string, unknown> }).request
      expect(request["data"]).toBeUndefined()
      expect(request["body"]).toBeUndefined()
    }
  })
})
