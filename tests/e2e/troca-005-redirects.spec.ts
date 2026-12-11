import { expect, test } from "@playwright/test"

/**
 * TROCA-005 fase 2 — as denúncias do membro, a área do prestador e o convite de
 * prestador saíram do site: o endereço antigo responde 307 para a tela fundida
 * no app, com ID e token preservados (o spec afirma só status e Location).
 *
 * Espelha `grupos-redirect.spec.ts`: o 307 é lido antes do salto
 * (`maxRedirects: 0`).
 */

const ID = "41000000-0000-4000-8000-000000000051"
const TOKEN = "a".repeat(64)

test("as rotas antigas respondem 307 com ID, alvo e token preservados", async ({ request }) => {
  for (const [origem, destino] of [
    ["/denuncias?origem=aviso", "/app/ajuda?aba=denuncias&origem=aviso"],
    [`/denuncias/${ID}?origem=aviso`, `/app/ajuda?aba=denuncias&denuncia=${ID}&origem=aviso`],
    [`/denuncias/nova?tipo=post&id=${ID}`, `/app/ajuda?aba=denuncias&denunciar=post:${ID}`],
    ["/denuncias/nova?origem=aviso", "/app/ajuda?aba=denuncias&origem=aviso"],
    ["/prestador?origem=aviso", "/app/meu-negocio?origem=aviso"],
    ["/prestador/atendimento", "/app/meu-negocio?aba=pedidos"],
    ["/prestador/catalogo", "/app/meu-negocio?aba=catalogo"],
    ["/prestador/conta", "/app/meu-negocio?aba=conta"],
    ["/prestador/ficha", "/app/meu-negocio?aba=ficha"],
    [`/prestador/pedidos/${ID}`, `/app/meu-negocio?aba=pedidos&pedido=${ID}`],
    [`/prestador-convite/${TOKEN}`, `/app/entrar?prestador=${TOKEN}`],
  ] as const) {
    const resposta = await request.get(origem, { maxRedirects: 0 })
    expect(resposta.status(), origem).toBe(307)
    const localizacao = new URL(resposta.headers()["location"] ?? "", "http://127.0.0.1:3000")
    const esperado = new URL(destino, "http://127.0.0.1:3000")
    expect(localizacao.pathname, origem).toBe(esperado.pathname)
    for (const [chave, valor] of esperado.searchParams) {
      expect(localizacao.searchParams.get(chave), `${origem} → ${chave}`).toBe(valor)
    }
  }
})
