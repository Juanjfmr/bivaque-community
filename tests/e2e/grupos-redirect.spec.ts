import { expect, test } from "@playwright/test"

test("rotas antigas redirecionam para o app e preservam a consulta", async ({ request }) => {
  for (const [origem, destino] of [
    [
      "/groups/41000000-0000-4000-8000-000000000051?origem=aviso",
      "/app/grupo/41000000-0000-4000-8000-000000000051?origem=aviso",
    ],
    ["/groups?origem=aviso", "/app/comunidade?origem=aviso"],
    ["/community?origem=aviso", "/app/comunidade?origem=aviso"],
    ["/indicacoes?origem=aviso", "/app/comunidade?origem=aviso"],
    ["/recommendations?origem=aviso", "/app/comunidade?origem=aviso"],
    ["/communities/123/invite?origem=aviso", "/app/comunidade?origem=aviso"],
    ["/invite/token?origem=aviso", "/app/comunidade?origem=aviso"],
    ["/gerir-comunidades?origem=aviso", "/app/comunidade?origem=aviso"],
    ["/communities?origem=aviso", "/app/comunidade?origem=aviso"],
    ["/communities/123/indicar-prestador?origem=aviso", "/app/negocios?origem=aviso"],
    ["/communities/123/admin?origem=aviso", "/app/comunidade?origem=aviso"],
    ["/communities/123/admin/pending?origem=aviso", "/app/comunidade?origem=aviso"],
  ] as const) {
    const resposta = await request.get(origem, { maxRedirects: 0 })
    expect(resposta.status()).toBe(307)
    expect(resposta.headers()["location"]).toContain(destino)
  }
})
