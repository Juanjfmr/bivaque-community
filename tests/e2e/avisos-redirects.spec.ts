import { expect, test } from "@playwright/test"

const BASE_URL = process.env["APP_URL"] ?? "http://127.0.0.1:3000"

test("/notifications responde 307 para a caixa do app", async () => {
  const resposta = await fetch(`${BASE_URL}/notifications`, { redirect: "manual" })
  expect(resposta.status).toBe(307)
  const location = resposta.headers.get("location")
  expect(location).toBeTruthy()
  expect(new URL(location ?? "", BASE_URL).pathname).toBe("/app/avisos")
})
