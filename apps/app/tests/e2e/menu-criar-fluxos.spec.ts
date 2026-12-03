import { expect, test } from "@playwright/test"
import { simularCriar } from "./criar-ajuda"

test.beforeEach(async ({ page }) => simularCriar(page))

test("Criar > Pedir indicação navega e abre formulário de perguntas existente", async ({
  page,
}) => {
  await page.goto("/app/inicio")
  await page.locator('[data-acao="criar"]').click()
  await page.locator('[data-escolha="ask"]').click()
  await expect(page).toHaveURL(/\/app\/comunidade$/)
  await expect(page.locator('[data-fluxo="perguntar"]')).toBeVisible()
  await page
    .locator('[data-fluxo="perguntar"] input#nova-pergunta')
    .fill("Indicam um serviço de manutenção de bicicletas?")
  await page.getByRole("button", { name: "Revisar pergunta" }).click()
  await page.getByRole("button", { name: "Publicar pergunta" }).click()
  await expect(page).toHaveURL(/\/app\/pergunta\/90000000-/)
})

test("As sete escolhas do Criar têm destinos ou formulário, sem ação silenciosa", async ({
  page,
}) => {
  await page.goto("/app/inicio")
  await page.locator('[data-acao="criar"]').click()
  await expect(page.locator("[data-escolha]")).toHaveCount(7)
  await page.locator('[data-escolha="create-item"]').click()
  await expect(page.locator('[data-formulario-criacao="create-item"]')).toBeVisible()
  await page.getByRole("button", { name: "Voltar" }).click()
  // V1-004: indicar um negócio é a folha real de indicação com consentimento.
  await page.route(/\/api\/app\/indicacoes-profissionais(?:\?|$)/, (rota) =>
    rota.fulfill({ json: { pendentes: [], categorias: [{ id: "reparos", nome: "Reparos" }] } }),
  )
  await page.locator('[data-escolha="indicate"]').click()
  await expect(page.locator('[data-fluxo="indicar-profissional"]')).toBeVisible()
  await page.getByRole("button", { name: "Cancelar" }).click()
  await expect(page.locator('[data-escolha="create-event"]')).toBeVisible()
  await page.locator('[data-escolha="create-event"]').click()
  await expect(page.getByRole("heading", { name: "Novo encontro" })).toBeVisible()
  await page.getByRole("button", { name: "Fechar", exact: true }).click()
  // F07 (RUN-177): contratar serviço abre a folha do pedido com endereço
  // próprio; divulgar o negócio abre a gestão da ficha, que é onde ela nasce.
  await page.locator('[data-escolha="create-request"]').click()
  await expect(page).toHaveURL(/\/app\/pedidos\/novo$/)
  await page.goto("/app/inicio")
  await page.locator('[data-acao="criar"]').click()
  await page.locator('[data-escolha="my-biz"]').click()
  await expect(page).toHaveURL(/\/app\/meu-negocio$/)
  // Negócios é rota filha: a barra com o Criar só existe nas raízes no celular.
  await page.goto("/app/inicio")
  await page.locator('[data-acao="criar"]').click()
  await page.locator('[data-escolha="create-property"]').click()
  await expect(page).toHaveURL(/\/app\/mercado\?aba=imoveis$/)
  await expect(page.locator('[data-fluxo="rascunho-imovel"]')).toBeVisible()
})
