import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// A porta do Google no app (RUN-002). A rota não fala com o Google: pede a URL
// de autorização ao Supabase e devolve para o app navegar. O teste troca o
// cliente SSR e prova o contrato de origem, cabeçalho, provedores e
// `next` do callback e o PKCE em cookie (nunca na resposta).

const { criarClienteSSR, iniciarOAuth } = vi.hoisted(() => ({
  criarClienteSSR: vi.fn(),
  iniciarOAuth: vi.fn(),
}))

vi.mock("@supabase/ssr", () => ({ createServerClient: criarClienteSSR }))
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ getAll: () => [], set: vi.fn() })),
}))
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { cookies } from "next/headers"
import { POST } from "web/app/api/app/entry/oauth/route"
import { consentStepTarget } from "web/app/auth/callback/redirect-plan"

const ORIGEM = "http://localhost:3000"
const URL_DA_ROTA = `${ORIGEM}/app/api/app/entry/oauth`

function requisicao(opcoes: { origem?: string; cabecalho?: string; corpo?: unknown } = {}) {
  const headers: Record<string, string> = {
    origin: opcoes.origem ?? ORIGEM,
    "content-type": "application/json",
  }
  if (opcoes.cabecalho !== undefined) headers["x-bivaque-app"] = opcoes.cabecalho
  return new NextRequest(URL_DA_ROTA, {
    method: "POST",
    headers,
    body: JSON.stringify(opcoes.corpo ?? { provedor: "google" }),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("BIVAQUE_APP_ORIGINS", "")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:55321")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-de-teste")
  criarClienteSSR.mockReturnValue({ auth: { signInWithOAuth: iniciarOAuth } })
  iniciarOAuth.mockResolvedValue({
    data: { url: "https://accounts.google.com/o/oauth2/auth?client_id=x" },
    error: null,
  })
})

describe("POST /api/app/entry/oauth", () => {
  it("monta autorizacao nativa com PKCE sem acessar cookies", async () => {
    const resposta = await POST(
      new NextRequest(URL_DA_ROTA, {
        method: "POST",
        headers: {
          origin: "https://localhost",
          "x-bivaque-cliente": "loja",
          "x-bivaque-app": "bivaque-spa",
        },
        body: JSON.stringify({ provedor: "google", code_challenge: "a".repeat(43) }),
      }),
    )
    expect(resposta.status).toBe(200)
    const url = new URL((await resposta.json()).url)
    expect(url.pathname).toBe("/auth/v1/authorize")
    expect(url.searchParams.get("provider")).toBe("google")
    expect(url.searchParams.get("redirect_to")).toBe("bivaque://auth-callback")
    expect(url.searchParams.get("code_challenge")).toBe("a".repeat(43))
    expect(url.searchParams.get("code_challenge_method")).toBe("s256")
    expect(resposta.headers.get("set-cookie")).toBeNull()
    expect(cookies).not.toHaveBeenCalled()
    expect(criarClienteSSR).not.toHaveBeenCalled()
  })

  it.each([
    [{ provedor: "google" }, 400],
    [{ provedor: "google", code_challenge: "curto" }, 400],
    [{ provedor: "google", code_challenge: "!".repeat(43) }, 400],
    [{ provedor: "desconhecido", code_challenge: "a".repeat(43) }, 400],
  ])("recusa corpo nativo invalido", async (corpo, status) => {
    const resposta = await POST(
      new NextRequest(URL_DA_ROTA, {
        method: "POST",
        headers: {
          origin: "https://localhost",
          "x-bivaque-cliente": "loja",
          "x-bivaque-app": "bivaque-spa",
        },
        body: JSON.stringify(corpo),
      }),
    )
    expect(resposta.status).toBe(status)
    expect(cookies).not.toHaveBeenCalled()
  })

  it.each([
    [{ origin: ORIGEM }, 403],
    [{ origin: "null" }, 403],
    [{ origin: "https://localhost", cookie: "sb-projeto-auth-token=x" }, 400],
    [{ origin: "https://localhost", "x-bivaque-app": "" }, 403],
  ])("recusa origem, cookie ou cabecalho nativo invalido", async (headers, status) => {
    const resposta = await POST(
      new NextRequest(URL_DA_ROTA, {
        method: "POST",
        headers: { "x-bivaque-cliente": "loja", "x-bivaque-app": "bivaque-spa", ...headers },
        body: JSON.stringify({ provedor: "google", code_challenge: "a".repeat(43) }),
      }),
    )
    expect(resposta.status).toBe(status)
    expect(cookies).not.toHaveBeenCalled()
  })

  it("recusa origem fora da lista antes de falar com o Supabase", async () => {
    const resposta = await POST(
      requisicao({ origem: "https://mal.example", cabecalho: "bivaque-spa" }),
    )

    expect(resposta.status).toBe(403)
    expect(await resposta.json()).toEqual({ erro: "origem-recusada" })
    expect(criarClienteSSR).not.toHaveBeenCalled()
  })

  it("recusa sem o cabeçalho do app", async () => {
    const resposta = await POST(requisicao({ cabecalho: undefined }))

    expect(resposta.status).toBe(403)
    expect(await resposta.json()).toEqual({ erro: "cabecalho-ausente" })
    expect(iniciarOAuth).not.toHaveBeenCalled()
  })

  it("recusa provedor desconhecido", async () => {
    const resposta = await POST(
      requisicao({ cabecalho: "bivaque-spa", corpo: { provedor: "desconhecido" } }),
    )

    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toEqual({ erro: "provedor-invalido" })
    expect(iniciarOAuth).not.toHaveBeenCalled()
  })

  it("aceita Apple na web e no nativo", async () => {
    const web = await POST(requisicao({ cabecalho: "bivaque-spa", corpo: { provedor: "apple" } }))
    expect(web.status).toBe(200)
    expect(iniciarOAuth).toHaveBeenCalledWith(expect.objectContaining({ provider: "apple" }))

    const nativo = await POST(
      new NextRequest(URL_DA_ROTA, {
        method: "POST",
        headers: {
          origin: "https://localhost",
          "x-bivaque-cliente": "loja",
          "x-bivaque-app": "bivaque-spa",
        },
        body: JSON.stringify({ provedor: "apple", code_challenge: "a".repeat(43) }),
      }),
    )
    expect(nativo.status).toBe(200)
    expect(new URL((await nativo.json()).url).searchParams.get("provider")).toBe("apple")
  })

  it("devolve a URL e manda o callback de volta para a entrada do app", async () => {
    const resposta = await POST(requisicao({ cabecalho: "bivaque-spa" }))
    const corpo = (await resposta.json()) as { url: string }

    expect(resposta.status).toBe(200)
    expect(corpo.url).toContain("accounts.google.com")
    expect(iniciarOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: `${ORIGEM}/auth/callback?next=%2Fapp%2Fentrar`,
        skipBrowserRedirect: true,
      },
    })
  })

  const retornoValido = "/app/negocios?busca=bolo#lista"
  it.each([
    [retornoValido, `/app/entrar?redirect=${encodeURIComponent(retornoValido)}`],
    [
      "/admissions?tab=pendentes",
      `/app/entrar?redirect=${encodeURIComponent("/admissions?tab=pendentes")}`,
    ],
    [
      `/reports/${"60000000-0000-4000-8000-000000000001"}?estado=aberto`,
      `/app/entrar?redirect=${encodeURIComponent(`/reports/${"60000000-0000-4000-8000-000000000001"}?estado=aberto`)}`,
    ],
    ["https://hostil.invalid/app/negocios", "/app/entrar"],
    ["//hostil.invalid", "/app/entrar"],
    ["/app/../x", "/app/entrar"],
    ["/admissionsx", "/app/entrar"],
  ])("valida o retorno %s antes de enviar ao provedor", async (redirect, next) => {
    const resposta = await POST(
      requisicao({
        cabecalho: "bivaque-spa",
        corpo: { provedor: "google", redirect },
      }),
    )
    expect(resposta.status).toBe(200)
    expect(iniciarOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: `${ORIGEM}/auth/callback?next=${encodeURIComponent(next)}`,
        skipBrowserRedirect: true,
      },
    })
  })

  it("responde 503 quando o Supabase não devolve URL", async () => {
    iniciarOAuth.mockResolvedValue({ data: { url: null }, error: new Error("provider off") })

    const resposta = await POST(requisicao({ cabecalho: "bivaque-spa" }))

    expect(resposta.status).toBe(503)
    expect(await resposta.json()).toEqual({ erro: "oauth-indisponivel" })
  })

  it("responde 503 sem configuração do Supabase", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "")

    const resposta = await POST(requisicao({ cabecalho: "bivaque-spa" }))

    expect(resposta.status).toBe(503)
    expect(criarClienteSSR).not.toHaveBeenCalled()
  })
})

describe("consentStepTarget no callback", () => {
  it("não desvia para o /consent da web quando o destino é a entrada do app", () => {
    expect(consentStepTarget(false, "/app/entrar")).toBeNull()
  })

  it("continua desviando os destinos da web sem aceite", () => {
    expect(consentStepTarget(false, "/onboarding")).toBe("/consent")
  })
})
