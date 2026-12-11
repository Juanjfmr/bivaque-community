// RUN-133 / F05 — a tela antiga de eventos saiu e os endereços antigos passam a
// chegar às telas do app. Este spec prova só o status 307 e o Location, com
// id e query preservados; a tela de destino é do app e tem a própria prova.
//
// E2E da web depende do Next + Supabase local (CI); não roda neste worktree.

import { expect, test } from "@playwright/test"

// Evento semeado (Piquenique das famílias, 5..10 são `upcoming` no seed). O id
// precisa chegar ao destino; a existência não é o que este spec mede.
const EVENT_ID = "70000000-0000-4000-8000-000000000005"
const BASE_URL = process.env["APP_URL"] ?? "http://127.0.0.1:3000"

// `fetch` com redirect manual: o APIRequestContext do Playwright lança
// "Max redirect count exceeded" com maxRedirects 0 em vez de devolver o 307.
async function esperaTroca(
  caminho: string,
  destino: { pathname: string; query?: Record<string, string> },
): Promise<void> {
  const resposta = await fetch(`${BASE_URL}${caminho}`, { redirect: "manual" })
  expect(resposta.status, `status de ${caminho}`).toBe(307)

  const localizacao = resposta.headers.get("location")
  expect(localizacao, `location de ${caminho}`).toBeTruthy()
  const url = new URL(localizacao ?? "", "http://127.0.0.1:3000")
  expect(url.pathname, `destino de ${caminho}`).toBe(destino.pathname)
  for (const [chave, valor] of Object.entries(destino.query ?? {})) {
    expect(url.searchParams.get(chave), `query ${chave} de ${caminho}`).toBe(valor)
  }
}

test.describe("endereços antigos de eventos", () => {
  test("/events chega à agenda preservando a query", async () => {
    await esperaTroca("/events?origem=aviso&texto=ol%C3%A1", {
      pathname: "/app/agenda",
      query: { origem: "aviso", texto: "olá" },
    })
  })

  test("/events/:id chega ao encontro com o mesmo id e a query", async () => {
    await esperaTroca(`/events/${EVENT_ID}?origem=aviso`, {
      pathname: `/app/evento/${EVENT_ID}`,
      query: { origem: "aviso" },
    })
  })

  test("/events/novo chega à agenda, não a um encontro chamado novo", async () => {
    await esperaTroca("/events/novo?origem=aviso", {
      pathname: "/app/agenda",
      query: { origem: "aviso" },
    })
  })
})
