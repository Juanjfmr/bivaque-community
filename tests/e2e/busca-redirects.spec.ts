import { expect, test } from "@playwright/test"

const BASE_URL = process.env["APP_URL"] ?? "http://127.0.0.1:3000"

test("/explorar/busca responde 307 para o app com o termo", async () => {
  const caminho = "/explorar/busca?q=escola"
  const resposta = await fetch(`${BASE_URL}${caminho}`, { redirect: "manual" })
  expect(resposta.status).toBe(307)
  const location = resposta.headers.get("location")
  expect(location).toBeTruthy()
  const destino = new URL(location ?? "", BASE_URL)
  expect(destino.pathname).toBe("/app/busca")
  expect(destino.searchParams.get("q")).toBe("escola")
})
