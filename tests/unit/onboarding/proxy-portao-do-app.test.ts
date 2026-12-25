import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// SEC-007: o portão do proxy abre `/app` (a porta do app) por pasta — o caminho
// exato ou `/app/…` —, não por prefixo solto. Com `startsWith("/app")` qualquer
// rota que começasse por essas três letras (`/application`, `/approve`, uma
// rota futura) passava sem sessão. O teste roda o `proxy` de verdade, com o
// cliente do Supabase trocado por um que não tem sessão nenhuma.
//
// SEC-010: o bypass `BIVAQUE_AUTH_BYPASS` só pode valer em development; fora
// dele o portão fecha com 503 (nunca `NextResponse.next()`), e `/landing` deixa
// de ser entrada de página; com a landing removida, os assets de `/landing/…` também fecharam.

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
  })),
}))

type Proxy = (request: NextRequest) => Promise<Response>

type Ambiente = Readonly<{ bypass?: string | null; nodeEnv?: string | null }>

async function carregarProxy({ bypass = "", nodeEnv = "test" }: Ambiente = {}): Promise<Proxy> {
  vi.resetModules()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "chave-anonima")
  vi.stubEnv("BIVAQUE_AUTH_BYPASS", bypass === null ? undefined : bypass)
  vi.stubEnv("NODE_ENV", nodeEnv === null ? undefined : nodeEnv)
  const modulo = await import("web/proxy")
  return modulo.proxy as Proxy
}

const pedir = (proxy: Proxy, caminho: string) =>
  proxy(new NextRequest(`http://localhost:3000${caminho}`))

const passou = (resposta: Response) => resposta.headers.get("x-middleware-next") === "1"
// TROCA-005: o portão manda quem não tem sessão direto para a entrada do app,
// num salto (o `/login` da web só era um intermediário do next.config).
const foiParaEntrada = (resposta: Response) =>
  resposta.status === 307 &&
  new URL(resposta.headers.get("location") ?? "").pathname === "/app/entrar"

describe("portão do proxy para /app", () => {
  let proxy: Proxy

  beforeEach(async () => {
    proxy = await carregarProxy()
  })

  it.each(["/app", "/app/", "/app/entrar", "/app/assets/index-abc.js"])(
    "%s é a porta do app e passa sem sessão",
    async (caminho) => {
      expect(passou(await pedir(proxy, caminho))).toBe(true)
    },
  )

  it.each([
    "/app/conversas",
    "/app/conversa/41000000-0000-4000-8000-000000000051",
    "/app/anuncio/41000000-0000-4000-8000-000000000051",
    "/app/pergunta/41000000-0000-4000-8000-000000000051",
    "/app/pedidos",
    "/app/pedido/41000000-0000-4000-8000-000000000051",
    "/app/negocio/41000000-0000-4000-8000-000000000051",
    "/app/bloqueados",
    "/app/voce",
    "/app/inicio",
    "/app/busca",
  ])("LAN-TROCA: %s chega ao portão do app sem voltar à web", async (caminho) => {
    expect(passou(await pedir(proxy, caminho))).toBe(true)
  })

  it.each(["/application", "/approve", "/apple-touch", "/app-secreto", "/appx/entrar"])(
    "%s NÃO é o app: segue para a entrada do app sem sessão",
    async (caminho) => {
      const resposta = await pedir(proxy, caminho)
      expect(passou(resposta)).toBe(false)
      expect(foiParaEntrada(resposta)).toBe(true)
    },
  )

  it("os outros caminhos públicos continuam abertos (a mudança é só do /app)", async () => {
    for (const caminho of [
      "/api/app/entry/otp",
      "/auth/callback-error",
      "/ajuda",
      "/conta-apagada",
    ]) {
      expect(passou(await pedir(proxy, caminho)), caminho).toBe(true)
    }
  })
})

describe("/landing saiu: nem página nem asset é público", () => {
  let proxy: Proxy

  beforeEach(async () => {
    proxy = await carregarProxy()
  })

  it.each(["/landing/hero-bivaque-arrival.webp", "/landing/v8/hero.webp", "/landing/qualquer"])(
    "%s não é mais público: sem sessão vai à entrada do app",
    async (caminho) => {
      const resposta = await pedir(proxy, caminho)
      expect(passou(resposta)).toBe(false)
      expect(foiParaEntrada(resposta)).toBe(true)
    },
  )

  it("o caminho exato /landing não é público: sem sessão vai à entrada do app", async () => {
    const resposta = await pedir(proxy, "/landing")
    expect(passou(resposta)).toBe(false)
    expect(foiParaEntrada(resposta)).toBe(true)
  })

  it("prefixo solto não abre /landingx nem /convite/ABCD1234", async () => {
    for (const caminho of ["/landingx", "/convite/ABCD1234"]) {
      const resposta = await pedir(proxy, caminho)
      expect(passou(resposta), caminho).toBe(false)
      expect(foiParaEntrada(resposta), caminho).toBe(true)
    }
  })
})

describe("bypass de autenticação só em development", () => {
  // /community exige sessão; /app é público e não provaria nada aqui.
  const semSessao = "/community"

  it("development + BIVAQUE_AUTH_BYPASS=true passa", async () => {
    const proxy = await carregarProxy({ bypass: "true", nodeEnv: "development" })
    expect(passou(await pedir(proxy, semSessao))).toBe(true)
  })

  it.each(["test", "production"])(
    "NODE_ENV=%s + bypass=true responde 503, não NextResponse.next",
    async (nodeEnv) => {
      const erro = vi.spyOn(console, "error").mockImplementation(() => {})
      const proxy = await carregarProxy({ bypass: "true", nodeEnv })
      const resposta = await pedir(proxy, semSessao)
      expect(resposta.status).toBe(503)
      expect(passou(resposta)).toBe(false)
      expect(await resposta.text()).toContain("development")
      expect(erro).toHaveBeenCalled()
      erro.mockRestore()
    },
  )

  it("NODE_ENV ausente + bypass=true responde 503, não NextResponse.next", async () => {
    const erro = vi.spyOn(console, "error").mockImplementation(() => {})
    const proxy = await carregarProxy({ bypass: "true", nodeEnv: null })
    const resposta = await pedir(proxy, semSessao)
    expect(resposta.status).toBe(503)
    expect(passou(resposta)).toBe(false)
    expect(erro).toHaveBeenCalled()
    erro.mockRestore()
  })

  it("bypass ausente ou false não muda nada: sem sessão, entrada do app", async () => {
    for (const bypass of [null, "false"]) {
      const proxy = await carregarProxy({ bypass })
      const resposta = await pedir(proxy, semSessao)
      expect(passou(resposta), String(bypass)).toBe(false)
      expect(foiParaEntrada(resposta), String(bypass)).toBe(true)
    }
  })
})

describe("proxy leva o caminho e a query do painel para a entrada", () => {
  it.each([
    ["/painel?tab=pendentes&q=maria", "/painel?tab=pendentes&q=maria"],
    [
      "/painel/verification/60000000-0000-4000-8000-000000000001?aba=1",
      "/painel/verification/60000000-0000-4000-8000-000000000001?aba=1",
    ],
    [
      "/painel/report/60000000-0000-4000-8000-000000000001?estado=aberto",
      "/painel/report/60000000-0000-4000-8000-000000000001?estado=aberto",
    ],
  ])("sem sessão, %s vira /app/entrar?redirect=...", async (caminho, esperado) => {
    vi.resetModules()
    const proxy = await carregarProxy()
    const resposta = await pedir(proxy, caminho)
    expect(resposta.status).toBe(307)
    const destino = new URL(resposta.headers.get("location") ?? "")
    expect(destino.pathname).toBe("/app/entrar")
    expect(destino.searchParams.get("redirect")).toBe(esperado)
  })
})
