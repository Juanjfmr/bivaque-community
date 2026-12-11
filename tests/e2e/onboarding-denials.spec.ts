import { expect, test } from "@playwright/test"
import { abreRotaAntiga, afirmaRedirectAntigo } from "./helpers/rota-antiga"

// As rotas antigas redirecionam ao app (307 de apps/web/next.config.ts). A casca
// atual não tem portão de sessão (docs/BACKLOG.md), então a prova é o redirect do
// servidor e a casca sem conteúdo protegido. /community -> /app/comunidade.
const PROTECTED_ROUTES = ["/community"]

test.describe("onboarding: denial paths", () => {
  test("protected routes send an anonymous visitor to the app, not to the content", async ({
    page,
  }) => {
    for (const route of PROTECTED_ROUTES) {
      // A rota antiga encaminha ao app no servidor
      await afirmaRedirectAntigo(page, route, "/app/comunidade")
      await abreRotaAntiga(page, route, "/app/comunidade")
    }
  })

  test("an anonymous visitor never renders community content", async ({ page }) => {
    // O servidor encaminha ao app, e o que aparece é só a casca em reconstrução:
    // nenhum conteúdo da comunidade (o feed mora atrás da API, que exige sessão).
    await abreRotaAntiga(page, "/community", "/app/comunidade")
  })

  test("/events redirects to the app agenda, and the query survives the HTTP hop", async ({
    page,
    request,
  }) => {
    // RUN-133/F05: /events saiu da lista de rotas que o portão vê — o redirect
    // de configuração roda antes dele. A query chega ao destino no 307; o
    // navegador também verifica a query na URL final do app.
    const redirect = await request.get("/events?origem=aviso", { maxRedirects: 0 })
    expect(redirect.status()).toBe(307)
    const location = redirect.headers()["location"] ?? ""
    expect(location).toContain("/app/agenda")
    expect(location).toContain("origem=aviso")

    await page.goto("/events?origem=aviso")

    await expect(page).toHaveURL(
      (url) => url.pathname === "/app/agenda" && url.searchParams.get("origem") === "aviso",
      { timeout: 30_000 },
    )
    await expect(page.getByText("Bivaque — em reconstrução")).toBeVisible()
  })

  test("the consent cookie is not a gate: garbage value changes nothing", async ({ page }) => {
    // Dado um cookie de consentimento adulterado
    await page
      .context()
      .addCookies([
        { name: "bivaque-consent-version", value: "garbage", path: "/", domain: "127.0.0.1" },
      ])

    // Quando o visitante anônimo tenta uma rota protegida
    await page.goto("/community")

    // Então o resultado é o mesmo de sempre — o cookie não concede nem nega nada.
    // ADR-20260907: o portão saiu do proxy; quem decide é a sessão. Sem sessão, o
    // servidor encaminha ao app e a casca não mostra nada protegido.
    await afirmaRedirectAntigo(page, "/community", "/app/comunidade")
    await abreRotaAntiga(page, "/community", "/app/comunidade")
  })

  test("consent page stays reachable as the exception path, not as a gate", async ({ page }) => {
    // ADR-20260907 manteve /consent como rota: é o caminho de exceção para quem
    // precisa reler ou registrar o aceite fora do cadastro. PORT-003: a tela é o
    // passo "Aceite" do protótipo, com o título da especificação.
    const response = await page.goto("/consent")
    expect(response?.ok()).toBeTruthy()

    await expect(page.getByRole("heading", { name: "Antes de entrar, as regras." })).toBeVisible()
  })

  test("onboarding denies an anonymous visitor", async ({ page }) => {
    // /onboarding saiu da web: o redirect de configuração (ENTRADA-WEB-ANTIGA)
    // leva a /app/entrar, no servidor.
    await page.goto("/onboarding")
    await page.waitForURL(/\/app\/entrar/)
  })

  test("health endpoint is always accessible", async ({ request }) => {
    const response = await request.get("/api/health")
    await expect(response).toBeOK()
    expect(await response.text()).toBe('{"status":"ok"}')
  })

  test("API onboarding endpoint requires auth", async ({ request }) => {
    const response = await request.post("/api/onboarding", {
      data: { action: "verify-cpf", cpf: "00000000000" },
    })
    expect(response.status()).toBe(401)
  })

  test("API onboarding endpoint rejects missing action", async ({ request }) => {
    const response = await request.post("/api/onboarding", {
      headers: { Authorization: "Bearer invalid-token" },
      data: {},
    })
    expect(response.status()).toBe(401)
  })
})
