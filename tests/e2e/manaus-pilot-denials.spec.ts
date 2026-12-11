import { expect, test } from "@playwright/test"
import { abreRotaAntiga, afirmaRedirectAntigo } from "./helpers/rota-antiga"
import { CURRENT_CONSENT, seedSession } from "./helpers/session"

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

async function setConsentCookie(page: import("@playwright/test").Page) {
  // Given a fresh page context
  // When the consent cookie is set
  await page
    .context()
    .addCookies([
      { name: "bivaque-consent-version", value: CURRENT_CONSENT, path: "/", domain: "127.0.0.1" },
    ])
}

// ---------------------------------------------------------------------------
// Denial 1: as rotas antigas respondem 307 ao app. A casca atual não tem portão
// de sessão (volta com a nova interface, docs/BACKLOG.md): a prova é o redirect
// do servidor, a casca sem conteúdo protegido e, onde o teste nomeia a leitura,
// a API recusando sem sessão.
// ---------------------------------------------------------------------------

test.describe("anonymous visitor: protected route denial", () => {
  // Destinos de apps/web/next.config.ts (`redirects()`): /community e
  // /recommendations -> /app/comunidade.
  const PROTECTED_ROUTES = ["/community", "/recommendations"]

  for (const route of PROTECTED_ROUTES) {
    test(`${route} refuses an anonymous visitor and sends them to the app community`, async ({
      page,
    }) => {
      // Given an unauthenticated browser
      // When the user navigates directly to a protected route
      await afirmaRedirectAntigo(page, route, "/app/comunidade")
      await abreRotaAntiga(page, route, "/app/comunidade")
    })
  }

  // 1b — RUN-172: o perfil próprio é do app. O endereço antigo é 307 para
  // /app/voce e a leitura que a tela fazia (GET /api/app/voce) é recusada sem
  // sessão: nenhum dado da pessoa aparece. Não é visita anônima que passa.
  test("the old profile URL lands on the app and the read is refused", async ({ page }) => {
    await afirmaRedirectAntigo(page, "/profile", "/app/voce")
    await abreRotaAntiga(page, "/profile", "/app/voce")

    expect((await page.request.get("/api/app/voce")).status()).toBe(401)
    await expect(page.getByText(/Sua cidade é/)).toHaveCount(0)
    // Sem leitura não há edição do perfil, nem a cidade que ele traria.
    await expect(page.getByRole("button", { name: /Editar/ })).toHaveCount(0)
    await expect(page.locator("#cidade")).toHaveCount(0)
  })

  test("an anonymous visitor cannot reach community by way of login", async ({ page }) => {
    // Given an unauthenticated browser
    // When the user tries to access /community
    await afirmaRedirectAntigo(page, "/community", "/app/comunidade")
    await abreRotaAntiga(page, "/community", "/app/comunidade")

    // When they try to navigate back to community, passing through the app
    await abreRotaAntiga(page, "/community", "/app/comunidade")

    // Then the redirect repeats — passar pelo app não concede sessão
    await afirmaRedirectAntigo(page, "/community", "/app/comunidade")
  })
})

// ---------------------------------------------------------------------------
// Denial 2: Private group admission — unauthenticated user cannot interact
// ---------------------------------------------------------------------------

test.describe("private group admission: denial paths", () => {
  test("an anonymous visitor cannot reach a private group directly", async ({ page }) => {
    // Given an unauthenticated browser
    // When the user navigates to a hypothetical private group URL
    const redirect = await page.request.get("/groups/some-private-group-id", { maxRedirects: 0 })
    expect(redirect.status()).toBe(307)
    expect(new URL(redirect.headers()["location"] ?? "", "http://127.0.0.1:3000").pathname).toBe(
      "/app/grupo/some-private-group-id",
    )
    expect((await page.request.get("/api/app/grupos/some-private-group-id")).status()).toBe(401)
    await page.goto("/app/grupo/some-private-group-id")

    // Then the app shell opens at the redirect target, and the API refusal above
    // does not depend on the group existing, so it leaks no existence
    await expect(page).toHaveURL((url) => url.pathname === "/app/grupo/some-private-group-id")
    await expect(page.getByText("Bivaque — em reconstrução")).toBeVisible()
  })
})

test.describe("DM without context: denial paths", () => {
  test("messages sem sessão chega ao app e recusa a leitura", async ({ page }) => {
    // Given a browser with the consent cookie but no Supabase session
    await setConsentCookie(page)

    // When the user navigates to the messages page
    await afirmaRedirectAntigo(page, "/messages", "/app/conversas")
    await abreRotaAntiga(page, "/messages", "/app/conversas")

    // Then the read the inbox made is refused without a session
    expect((await page.request.get("/api/app/conversas")).status()).toBe(401)
  })
})

// ---------------------------------------------------------------------------
// Denial 4: Non-Manaus locality denial
// ---------------------------------------------------------------------------

test.describe("non-Manaus locality: denial paths", () => {
  test("onboarding API rejects invalid CPF format without auth", async ({ request }) => {
    // Given a request with an empty CPF
    // When a client POSTs to /api/onboarding without auth
    const noAuthResp = await request.post("/api/onboarding", {
      data: { action: "verify-cpf", cpf: "" },
    })

    // Then the API rejects with 401 (unauthorized — no Bearer token)
    expect(noAuthResp.status()).toBe(401)
  })

  test("onboarding API rejects requests with invalid Bearer token", async ({ request }) => {
    // Given a request with a fake Bearer token
    // When a client POSTs to /api/onboarding
    const response = await request.post("/api/onboarding", {
      headers: { Authorization: "Bearer invalid-token" },
      data: { action: "verify-cpf", cpf: "00000000000" },
    })

    // Then the API rejects with 401
    expect(response.status()).toBe(401)
  })

  test("onboarding API rejects unknown action", async ({ request }) => {
    // Given a request with a fake Bearer token
    // When a client POSTs an unknown action
    const response = await request.post("/api/onboarding", {
      headers: { Authorization: "Bearer invalid-token" },
      data: { action: "unknown-action" },
    })

    // Then the API rejects with 401 (auth check runs before action dispatch)
    expect(response.status()).toBe(401)
  })
})

// ---------------------------------------------------------------------------
// Denial 5: Absolute trust boundary — API routes never leak private data
// ---------------------------------------------------------------------------

test.describe("trust boundary: API denial paths", () => {
  test("health endpoint is always publicly accessible", async ({ request }) => {
    // Given the production Next server
    // When an unauthenticated client requests the health endpoint
    const response = await request.get("/api/health")

    // Then the endpoint returns the operational contract
    await expect(response).toBeOK()
    expect(await response.text()).toBe('{"status":"ok"}')
  })

  test("manifest endpoint is always publicly accessible", async ({ request }) => {
    // Given the production Next server
    // When an unauthenticated client requests the manifest
    const response = await request.get("/api/manifest")

    // Then the manifest is served publicly
    await expect(response).toBeOK()
    const body = await response.json()
    expect(body.name).toBe("Bivaque")
  })

  test("onboarding API requires valid Bearer token — not just any header", async ({ request }) => {
    // Given a request with an Authorization header that is not Bearer
    // When a client POSTs to /api/onboarding without "Bearer " prefix
    const response = await request.post("/api/onboarding", {
      headers: { Authorization: "Basic dGVzdDp0ZXN0" },
      data: { action: "verify-cpf", cpf: "00000000000" },
    })

    // Then the API rejects with 401
    expect(response.status()).toBe(401)
  })

  test("onboarding API rejects POST without action field", async ({ request }) => {
    // Given a request with a fake token but no action
    // When a client POSTs empty body
    const response = await request.post("/api/onboarding", {
      headers: { Authorization: "Bearer fake-token" },
      data: {},
    })

    // Then the API rejects with 401 (auth check first)
    expect(response.status()).toBe(401)
  })
})

// ---------------------------------------------------------------------------
// Denial 6: Events denial — unauthenticated cannot RSVP
//
// RUN-133/F05: /events deixou de ser rota protegida pelo portão do proxy — o
// redirect de configuração roda ANTES dele e entrega a pessoa à agenda do app.
// A recusa não desapareceu, mudou de dono: o app recebe a rota e a API da agenda
// responde 401 sem sessão. Mesmo padrão já adotado para /messages (Denial 5).
// ---------------------------------------------------------------------------

test.describe("events RSVP: denial paths", () => {
  test("events page refuses an anonymous visitor inside the app agenda", async ({ page }) => {
    // Given an unauthenticated browser
    // When the user navigates to /events
    await afirmaRedirectAntigo(page, "/events", "/app/agenda")
    await abreRotaAntiga(page, "/events", "/app/agenda")

    // Then the agenda read is refused without a session, and no RSVP control shows
    expect((await page.request.get("/api/app/eventos")).status()).toBe(401)
    await expect(page.getByRole("button", { name: /^Vou/ })).toHaveCount(0)
  })
})

// ---------------------------------------------------------------------------
// Denial 7: the old notifications URL redirects before the proxy gate
// ---------------------------------------------------------------------------

test.describe("notifications redirect: anonymous visitor", () => {
  test("the old URL sends the visitor to the app notices", async ({ page }) => {
    await afirmaRedirectAntigo(page, "/notifications", "/app/avisos")
    await abreRotaAntiga(page, "/notifications", "/app/avisos")
  })
})

// ---------------------------------------------------------------------------
// Denial 8: Recommendations page denial
// ---------------------------------------------------------------------------

test.describe("recommendations: denial paths", () => {
  test("recommendations page sends an anonymous visitor to the app community", async ({ page }) => {
    // Given an unauthenticated browser
    // When the user navigates to /recommendations
    // Then the config redirect (before the proxy) hands them to the app, with no
    // protected content. ADR-20260907: o portão de consentimento saiu do proxy.
    await afirmaRedirectAntigo(page, "/recommendations", "/app/comunidade")
    await abreRotaAntiga(page, "/recommendations", "/app/comunidade")
  })
})

// ---------------------------------------------------------------------------
// Denial 9: Consent cookie tampering
// ---------------------------------------------------------------------------

// O cookie de consentimento deixou de ser portão (ADR-20260907-consentimento-no-
// cadastro). Estes testes provavam o portão; provar de novo seria provar
// comportamento removido. O que precisa continuar verdadeiro, e é o que eles
// verificam agora, é o contrário: **adulterar o cookie não muda nada** — não
// concede acesso a quem não tem sessão, e não expulsa quem tem. O cookie é
// atalho de navegação a partir da raiz, nunca autoridade (apps/web/proxy.ts:94-103;
// a autoridade é has_accepted_consent no servidor).
test.describe("consent cookie tampering: it is not a gate", () => {
  for (const [rotulo, valor] of [
    ["an outdated version", "0"],
    ["a garbage value", "garbage"],
  ] as const) {
    test(`${rotulo} does not grant an anonymous visitor any access`, async ({ page }) => {
      // Given a browser with a tampered consent cookie
      await page
        .context()
        .addCookies([
          { name: "bivaque-consent-version", value: valor, path: "/", domain: "127.0.0.1" },
        ])

      // When the user navigates to a protected route
      // Then the outcome is exactly the same as without any cookie: the 307 to the
      // app community and the shell with nothing protected. The cookie never
      // granted access, and after the ADR it does not deny it either
      await afirmaRedirectAntigo(page, "/community", "/app/comunidade")
      await abreRotaAntiga(page, "/community", "/app/comunidade")
    })
  }

  test("a tampered cookie does not lock a real session out of the app", async ({ page }) => {
    // Given a real seeded session AND a garbage consent cookie
    await seedSession(page.context())
    await page
      .context()
      .addCookies([
        { name: "bivaque-consent-version", value: "garbage", path: "/", domain: "127.0.0.1" },
      ])

    // When the member opens a protected route
    await page.goto("/community")

    // Then they stay in the app. É o defeito RUN-001 que o ADR foi criado para
    // matar: cookie limpo, expirado ou de versão antiga devolvia a pessoa ao
    // portão a cada visita.
    await expect(page).not.toHaveURL(/\/consent/)
    await expect(page).not.toHaveURL(/\/login/)
    await expect(page).not.toHaveURL(/\/app\/entrar/)
    await expect(page).toHaveURL((url) => url.pathname === "/app/comunidade")
  })

  test("consent page is always accessible regardless of cookie state", async ({ page }) => {
    // Given any consent cookie state
    // When the user navigates to /consent
    await page.goto("/consent")

    // Then the consent page renders regardless of auth state. PORT-003: sem
    // sessão não há aceite a registrar, então a tela diz o que falta (entrar) em
    // vez de oferecer um botão que só falha.
    await expect(page.getByRole("heading", { name: "Antes de entrar, as regras." })).toBeVisible()

    // And the way back to the account is always offered
    await expect(page.getByRole("link", { name: "Entrar" })).toBeVisible()
  })

  test("onboarding refuses an anonymous visitor into the app entry", async ({ page }) => {
    // Given a browser without a session
    // When the user navigates to /onboarding
    await page.goto("/onboarding")

    // Then the web sends the person on to /app/entrar (ENTRADA-WEB-ANTIGA, redirect
    // de configuração: o app em si não decide). O aceite não é mais cobrado aqui:
    // ele é condição de criar a conta (ver onboarding-denials.spec.ts).
    await page.waitForURL(/\/app\/entrar/)
  })
})

// ---------------------------------------------------------------------------
// Denial 10: Accessibility — no keyboard trap on denial pages
// ---------------------------------------------------------------------------

test.describe("accessibility on denial pages", () => {
  test("no keyboard trap on consent page", async ({ page }) => {
    // Given the consent page, com a sessão de quem vai registrar o aceite: sem
    // sessão a tela mostra o caminho de volta, e não haveria controle a testar.
    await seedSession(page.context())
    await page.goto("/consent")
    await page.waitForSelector("button", { timeout: 10000 })

    // Consent requires a deliberate checkbox before the submit is registered.
    // Verify keyboard users can select it and Tab moves focus away; no control
    // may trap a keyboard user on this pre-auth screen.
    const checkbox = page.getByRole("checkbox", { name: /Li e aceito a/ })
    await checkbox.focus()
    await expect(checkbox).toBeFocused()

    await page.keyboard.press("Space")
    await expect(checkbox).toBeChecked()

    await page.keyboard.press("Tab")
    await expect(checkbox).not.toBeFocused()
    await expect
      .poll(() => page.evaluate(() => document.activeElement !== document.body))
      .toBe(true)
  })

  test("no horizontal overflow on consent page at 375px", async ({ page }) => {
    // Given the mobile-375 viewport
    // When the consent page loads
    await page.goto("/consent")

    // Then there is no horizontal overflow
    await page.waitForSelector("body")
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth)
    const viewportWidth = await page.evaluate(() => window.innerWidth)
    expect(bodyWidth).toBeLessThanOrEqual(viewportWidth)
  })
})
