import { expect, type Page } from "@playwright/test"

// O servidor encaminha o endereço antigo da web ao app (apps/web/next.config.ts,
// `redirects()`), antes do proxy. A tela nova do app decide o que mostrar a quem
// não tem sessão: aba de membro mostra o convite "Entre para participar" sem
// conteúdo de membro, /app/entrar mostra a abertura da entrada e caminho sem tela
// mostra "Página não encontrada". A prova de servidor é o 307 com a Location do
// config e a URL final no app; a recusa de dados é a API (401 sem sessão) ou a
// ausência do conteúdo protegido, conforme o caso.

const TELAS: Readonly<Record<string, Readonly<{ titulo: string; conteudoDeMembro?: string }>>> = {
  "/app": { titulo: "Entre para participar", conteudoDeMembro: "Explorar" },
  "/app/inicio": { titulo: "Entre para participar", conteudoDeMembro: "Explorar" },
  "/app/comunidade": { titulo: "Entre para participar", conteudoDeMembro: "Comunidade" },
  "/app/conversas": { titulo: "Entre para participar", conteudoDeMembro: "Conversas" },
  "/app/avisos": { titulo: "Entre para participar", conteudoDeMembro: "Notificações" },
  "/app/guia": { titulo: "Entre para participar", conteudoDeMembro: "Guia da cidade" },
  "/app/voce": { titulo: "Entre para participar", conteudoDeMembro: "Você" },
  "/app/negocios": { titulo: "Negócios" },
  "/app/entrar": { titulo: "Gente de confiança, perto de casa." },
}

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

/** Navega ao endereço antigo e confirma o destino final sob /app/ e a tela sem sessão. */
export async function abreRotaAntiga(page: Page, origem: string, destino: string): Promise<void> {
  await page.goto(origem)
  await expect(page).toHaveURL((url) => url.pathname === destino, { timeout: 30_000 })

  const tela = TELAS[destino]
  if (tela === undefined) {
    await expect(
      page.getByRole("heading", { name: "Página não encontrada", exact: true }),
    ).toBeVisible()
    return
  }
  await expect(page.getByRole("heading", { name: tela.titulo, exact: true })).toBeVisible()
  if (tela.conteudoDeMembro !== undefined) {
    await expect(
      page.getByRole("heading", { name: tela.conteudoDeMembro, exact: true }),
    ).toHaveCount(0)
  }
}
