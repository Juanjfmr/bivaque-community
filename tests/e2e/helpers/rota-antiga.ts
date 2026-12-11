import { expect, type Page } from "@playwright/test"

// O servidor encaminha o endereço antigo da web ao app (apps/web/next.config.ts,
// `redirects()`), antes do proxy. A casca atual do app não tem portão de sessão
// (a volta dele está em docs/BACKLOG.md), então o visitante sem sessão fica no
// destino do redirect e vê só "Bivaque — em reconstrução". A prova de servidor
// é o 307 com a Location do config e a URL final no app; a recusa de dados é
// a API (401 sem sessão) ou a ausência do conteúdo protegido, conforme o caso.

/** 307 de configuração: status e caminho da Location, sem seguir o salto. */
export async function afirmaRedirectAntigo(
  page: Page,
  origem: string,
  destino: string,
): Promise<void> {
  const resposta = await page.request.get(origem, { maxRedirects: 0 })
  expect(resposta.status(), `${origem} responde 307`).toBe(307)
  const location = new URL(resposta.headers()["location"] ?? "", "http://127.0.0.1:3000")
  expect(location.pathname, `${origem} encaminha ao destino do config`).toBe(destino)
}

/** Navega ao endereço antigo e confirma o destino final sob /app/ e a casca. */
export async function abreRotaAntiga(page: Page, origem: string, destino: string): Promise<void> {
  await page.goto(origem)
  await expect(page).toHaveURL((url) => url.pathname === destino, { timeout: 30_000 })
  await expect(page.getByText("Bivaque — em reconstrução")).toBeVisible()
}
