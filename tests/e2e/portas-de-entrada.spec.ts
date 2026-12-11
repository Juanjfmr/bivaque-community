import { expect, test } from "@playwright/test"

// Portas criadas em 22/09/2026 para rotas que só se alcançavam digitando a URL (achados do
// rastreador de links, tests/e2e/link-crawl.spec.ts). As regras de redirect do next.config
// ficam; o spec afirma só status e Location. Só leitura: não cria nem altera linha.

const BASE_URL = process.env["APP_URL"] ?? "http://127.0.0.1:3000"
const PROPERTY = "b2000000-0000-4000-8000-000000000001"
const GUIDE_ENTRY = "a0000000-0000-4000-8000-000000000003"

async function destinoDe(caminho: string) {
  const resposta = await fetch(`${BASE_URL}${caminho}`, { redirect: "manual" })
  expect(resposta.status, `status de ${caminho}`).toBe(307)
  return new URL(resposta.headers.get("location") ?? "", BASE_URL)
}

test.describe("portas de entrada", () => {
  test("o anúncio de imóvel e a edição antiga levam ao anúncio do app", async () => {
    // RUN-164: a edição web saiu. Quem aterrissa no anúncio não ganha a porta de
    // gestão por URL direta: o destino é sempre a tela do anúncio.
    expect((await destinoDe(`/imoveis/${PROPERTY}`)).pathname).toBe(`/app/anuncio/${PROPERTY}`)
    expect((await destinoDe(`/imoveis/${PROPERTY}/editar`)).pathname).toBe(
      `/app/anuncio/${PROPERTY}`,
    )
  })

  test("a lista, o criar e os alertas migram para o app", async () => {
    for (const caminho of ["/imoveis", "/imoveis/novo"]) {
      const destino = await destinoDe(caminho)
      expect(destino.pathname, caminho).toBe("/app/mercado")
      expect(destino.searchParams.get("aba"), caminho).toBe("imoveis")
    }
    // RUN-169: a gestão dos alertas também é do app.
    expect((await destinoDe("/imoveis/alertas")).pathname).toBe("/app/imoveis/alertas")
  })

  test("a lista e o verbete do Guia migram para o app", async () => {
    expect((await destinoDe("/guide")).pathname).toBe("/app/guia")
    expect((await destinoDe(`/guide/${GUIDE_ENTRY}`)).pathname).toBe(`/app/guia/${GUIDE_ENTRY}`)
  })
})
