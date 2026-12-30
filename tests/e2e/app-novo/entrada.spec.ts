import { expect, test } from "@playwright/test"
import { criarPersona, registrarDiagnosticoDeFalha } from "./apoio"

registrarDiagnosticoDeFalha()

test("membro com sessão chega ao Explorar, visitante recebe o convite e sair funciona", async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto("/app")
  await expect(page.getByRole("heading", { name: "Entre para participar" })).toBeVisible()
  await expect(
    page.getByText("Você está vendo sem conta. Crie a sua para perguntar, salvar e indicar."),
  ).toBeVisible()

  await criarPersona(page, baseURL, { prefixo: "entrada" })
  await page.goto("/app")
  await expect(page.getByRole("heading", { name: "Manaus", level: 1 })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Do que você precisa hoje?" })).toBeVisible()

  // No celular a linha do Você sai com um toque; no computador, a tela Conta e privacidade.
  const celular = (page.viewportSize()?.width ?? 0) < 1000
  await page.goto(celular ? "/app/voce" : "/app/voce?opcao=conta")
  await expect(page.getByRole("heading", { name: "Conta e privacidade" })).toBeVisible()
  await page.getByRole("button", { name: "Sair da conta" }).click()
  await page.waitForURL((url) => url.pathname === "/app/" || url.pathname === "/app")
  await expect(page.getByRole("heading", { name: "Entre para participar" })).toBeVisible()

  const leitura = await page.request.get("/api/app/voce")
  expect(leitura.status(), "a sessão encerrada não lê mais os dados da conta").toBe(401)
  const cookies = await context.cookies()
  expect(cookies.some((cookie) => /^sb-.*-auth-token$/.test(cookie.name))).toBe(false)
})
