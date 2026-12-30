import { describe, expect, it } from "vitest"
import nextConfig from "../../../apps/web/next.config"

// SEC-007: nenhuma resposta do Next pode ser emoldurada por outro site. O teste
// lê a configuração real (a que o servidor aplica), não o texto do arquivo.

describe("cabeçalhos de segurança do Next", () => {
  it("toda rota responde com frame-ancestors 'none' e X-Frame-Options DENY", async () => {
    expect(typeof nextConfig.headers).toBe("function")
    const regras = await nextConfig.headers?.()
    const todas = regras?.find((regra) => regra.source === "/:path*")
    expect(todas, "precisa haver uma regra para todas as rotas").toBeDefined()
    const porNome = Object.fromEntries(
      (todas?.headers ?? []).map((cabecalho) => [cabecalho.key.toLowerCase(), cabecalho.value]),
    )
    expect(porNome["content-security-policy"]).toBe("frame-ancestors 'none'")
    expect(porNome["x-frame-options"]).toBe("DENY")
    expect(porNome["x-content-type-options"]).toBe("nosniff")
    expect(porNome["referrer-policy"]).toBe("strict-origin-when-cross-origin")
    expect(porNome["permissions-policy"]).toBe(
      "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    )
    expect(porNome["cross-origin-opener-policy"]).toBe("same-origin")
    expect(porNome["strict-transport-security"]).toBe("max-age=63072000; includeSubDomains")
  })

  it("aplica CSP estática ao app", async () => {
    const regras = await nextConfig.headers?.()
    const app = regras?.find((regra) => regra.source === "/app/:path*")
    const csp = app?.headers.find((cabecalho) => cabecalho.key === "Content-Security-Policy")?.value
    expect(csp).toContain("script-src 'self';")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("base-uri 'self'")
    expect(csp).toContain("form-action 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toContain("nonce-")
  })

  it("guarda para sempre só os arquivos com hash do app, e nunca o index.html no lugar deles", async () => {
    const regras = (await nextConfig.headers?.()) ?? []
    const comCache = regras.filter((regra) =>
      regra.headers.some((cabecalho) => cabecalho.key === "Cache-Control"),
    )
    expect(comCache).toEqual([
      {
        source: "/app/assets/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ])
    const reescritas = (await nextConfig.rewrites?.()) as { source: string }[]
    const doApp = reescritas.find((regra) => regra.source.startsWith("/app/:"))
    const padrao = new RegExp(`^/app/${doApp?.source.slice("/app/:caminho".length)}$`)
    expect(padrao.test("/app/comunidade")).toBe(true)
    expect(padrao.test("/app/pergunta/abc")).toBe(true)
    expect(padrao.test("/app/assets/icones-antigo.svg")).toBe(false)
  })

  it("restringe respostas da API", async () => {
    const regras = await nextConfig.headers?.()
    const api = regras?.find((regra) => regra.source === "/api/:path*")
    expect(
      api?.headers.find((cabecalho) => cabecalho.key === "Content-Security-Policy")?.value,
    ).toBe("default-src 'none'; frame-ancestors 'none'")
  })

  it("permite ao service worker buscar recursos da propria origem", async () => {
    const regras = await nextConfig.headers?.()
    const worker = regras?.find((regra) => regra.source === "/api/sw")
    expect(
      worker?.headers.find((cabecalho) => cabecalho.key === "Content-Security-Policy")?.value,
    ).toBe("default-src 'none'; connect-src 'self'; frame-ancestors 'none'")
  })

  it("preserva a CSP do descadastro", async () => {
    const regras = await nextConfig.headers?.()
    const rota = regras?.find((regra) => regra.source === "/api/app/resumo/descadastro")
    expect(
      rota?.headers.find((cabecalho) => cabecalho.key === "Content-Security-Policy")?.value,
    ).toBe("default-src 'none'; frame-ancestors 'none'; base-uri 'none'")
  })

  it("nenhuma regra afrouxa o enquadramento para um caminho específico", async () => {
    const regras = (await nextConfig.headers?.()) ?? []
    for (const regra of regras) {
      for (const cabecalho of regra.headers) {
        if (cabecalho.key.toLowerCase() === "x-frame-options") expect(cabecalho.value).toBe("DENY")
        if (cabecalho.key.toLowerCase() === "content-security-policy") {
          expect(cabecalho.value).toContain("frame-ancestors 'none'")
        }
      }
    }
  })
})
