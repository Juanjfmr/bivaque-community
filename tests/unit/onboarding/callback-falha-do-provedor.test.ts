import { beforeEach, describe, expect, it, vi } from "vitest"
import { callbackFailureTarget } from "web/app/auth/callback/redirect-plan"
import { GET } from "web/app/auth/callback/route"

const deps = vi.hoisted(() => ({
  troca: vi.fn(),
  lerAceite: vi.fn(),
}))
vi.mock("next/headers", () => ({ cookies: vi.fn() }))
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { exchangeCodeForSession: deps.troca } }),
}))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => ({
    from: () => ({ select: () => ({ eq: deps.lerAceite }) }),
  }),
}))

const ORIGEM = "https://bivaque.example.invalid"

function pedido(next: string, code?: string) {
  const busca = new URLSearchParams({ next })
  if (code) busca.set("code", code)
  return new Request(`${ORIGEM}/auth/callback?${busca}`)
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "teste")
})

// RUN-004: a falha do Google/Apple não pode terminar no callback-error da web
// quando o fluxo começou na porta do app. A pessoa volta para `/app/entrar` com
// um marcador fixo, e a tela mostra a mensagem sem detalhe técnico.

describe("destino da falha do callback", () => {
  it("qualquer destino do app volta para a porta com o marcador", () => {
    expect(callbackFailureTarget("/app/entrar")).toBe("/app/entrar?erro=provedor")
    expect(callbackFailureTarget("/app/inicio?x=1")).toBe("/app/entrar?erro=provedor")
    expect(callbackFailureTarget("/app/comunidade")).toBe("/app/entrar?erro=provedor")
    expect(callbackFailureTarget("/app")).toBe("/app/entrar?erro=provedor")
  })

  it("confirmação de e-mail continua no painel expirado", () => {
    expect(callbackFailureTarget("/auth/confirmar-email")).toBe(
      "/auth/confirmar-email?estado=expirado",
    )
  })

  it("o resto continua no callback-error, sem detalhe sensível", () => {
    expect(callbackFailureTarget("/onboarding")).toBe("/auth/callback-error")
    expect(callbackFailureTarget("/")).toBe("/auth/callback-error")
  })

  it.each([undefined, "recusado"])(
    "preserva o retorno do app na falha com código %s",
    async (code) => {
      deps.troca.mockResolvedValue({ error: { message: "detalhe interno" } })
      const redirects = [
        "/app/negocios?busca=bolo#lista",
        "/painel?tab=pendentes",
        "/painel/report/60000000-0000-4000-8000-000000000001?estado=aberto",
      ]
      for (const redirect of redirects) {
        const resposta = await GET(pedido(`/app/entrar?${new URLSearchParams({ redirect })}`, code))
        const busca = new URLSearchParams({ erro: "provedor", redirect })
        expect(resposta.headers.get("location")).toBe(`${ORIGEM}/app/entrar?${busca}`)
      }
    },
  )

  it.each(["//hostil.invalid", "/app/../x", "/app/entrar?redirect=%2F%2Fhostil.invalid"])(
    "descarta o destino inválido %s na falha",
    async (next) => {
      deps.troca.mockResolvedValue({ error: { message: "detalhe interno" } })
      const resposta = await GET(pedido(next, "recusado"))
      const destino = next.startsWith("/app/entrar?")
        ? "/app/entrar?erro=provedor"
        : "/auth/callback-error"
      expect(resposta.headers.get("location")).toBe(`${ORIGEM}${destino}`)
    },
  )

  it("exige aceite se o caminho normalizado sai do app", async () => {
    deps.troca.mockResolvedValue({ data: { user: { id: "conta-sintetica" } }, error: null })
    deps.lerAceite.mockResolvedValue({ count: 0, error: null })
    const resposta = await GET(pedido("/app/../x", "valido"))
    expect(deps.lerAceite).toHaveBeenCalledWith("user_id", "conta-sintetica")
    expect(resposta.headers.get("location")).toBe(`${ORIGEM}/consent`)
  })

  it("falha de leitura do aceite encerra o callback", async () => {
    deps.troca.mockResolvedValue({ data: { user: { id: "conta-sintetica" } }, error: null })
    deps.lerAceite.mockResolvedValue({ count: null, error: { message: "banco indisponível" } })
    const resposta = await GET(pedido("/onboarding", "valido"))
    expect(resposta.headers.get("location")).toBe(`${ORIGEM}/auth/callback-error`)
  })
})
