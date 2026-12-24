import { test as base, expect } from "@playwright/test"

const test = base.extend<{ vigiarCsp: undefined }>({
  vigiarCsp: [
    async ({ page }, use) => {
      const violacoes: string[] = []
      await page.exposeBinding("registrarViolacaoCsp", (_origem, diretiva: string) => {
        violacoes.push(diretiva)
      })
      await page.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (evento) => {
          void (
            window as unknown as { registrarViolacaoCsp: (valor: string) => Promise<void> }
          ).registrarViolacaoCsp(evento.violatedDirective)
        })
      })
      page.on("console", (mensagem) => {
        if (mensagem.text().includes("Content Security Policy")) violacoes.push(mensagem.text())
      })
      await use(undefined)
      expect(violacoes, "violações de CSP").toEqual([])
    },
    { auto: true },
  ],
})

test("a raiz e a entrada do app carregam sob CSP", async ({ page }) => {
  const raiz = await page.goto("/")
  expect(raiz?.headers()["content-security-policy"]).toContain("'strict-dynamic'")
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Mudar de cidade não precisa ser começar do zero.",
    }),
  ).toBeVisible()
  // o script da página só roda se levar o nonce: ele é quem monta as escolhas
  await expect(page.getByRole("radio", { name: "Faxina" })).toBeAttached()
  const nonce = await page
    .locator("script[nonce]")
    .evaluateAll((scripts) => scripts.map((script) => (script as HTMLScriptElement).nonce)[0])
  expect(nonce).toBeTruthy()
  expect(raiz?.headers()["content-security-policy"]).toContain(`'nonce-${nonce}'`)
  await page.reload()
  const novoNonce = await page
    .locator("script[nonce]")
    .evaluateAll((scripts) => scripts.map((script) => (script as HTMLScriptElement).nonce)[0])
  expect(novoNonce).toBeTruthy()
  expect(novoNonce).not.toBe(nonce)
  const entrada = await page.goto("/app/entrar")
  expect(entrada?.headers()["content-security-policy"]).toContain("script-src 'self';")
})
