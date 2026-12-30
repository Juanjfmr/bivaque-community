import { expect, test } from "@playwright/test"
import {
  criarAnuncio,
  criarPersona,
  criarPersonaEmOutroContexto,
  publicarPergunta,
  registrarDiagnosticoDeFalha,
  textoUnico,
} from "./apoio"

registrarDiagnosticoDeFalha()

/** Cidade pequena, que a semeadura não usa: abre sempre no "começo da cidade". */
const CIDADE_NOVA = "Uiramutã"

test("olhar outra cidade é só leitura; mudar troca a cidade e fecha uma nova troca", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000)
  await criarPersona(page, baseURL, { prefixo: "cidade" })
  const deManaus = textoUnico("Alguém indica costureira em Manaus")
  await publicarPergunta(page, deManaus)

  // Consulta: a pílula abre a folha e a cidade escolhida abre só para ler.
  await page.goto("/app/")
  await page.getByRole("button", { name: /^Manaus/ }).click()
  const folha = page.getByRole("dialog")
  await expect(folha.getByRole("button", { name: /Manaus.*Sua cidade/ })).toBeVisible()
  await folha.getByRole("button", { name: "Conhecer outra cidade" }).click()
  await folha.getByLabel("Escreva a cidade").fill(CIDADE_NOVA)
  await folha.getByRole("button", { name: `${CIDADE_NOVA}, RR` }).click()
  await page.waitForURL(/\/app\/cidade\//)
  await expect(page.getByRole("heading", { name: CIDADE_NOVA, level: 1 })).toBeVisible()
  await expect(page.getByText("Só leitura", { exact: true })).toBeVisible()
  await expect(page.getByText("Sua cidade continua sendo Manaus.")).toBeVisible()

  // Mudança: o destino vem escolhido, pede confirmação e abre a cidade nova.
  await page.getByRole("button", { name: "Vou me mudar para cá" }).click()
  await expect(page.getByText(`${CIDADE_NOVA}, RR`)).toBeVisible()
  await expect(page.getByLabel("Até quando você fica em Manaus?")).not.toHaveValue("")
  await page.getByRole("button", { name: `Mudar para ${CIDADE_NOVA}` }).click()
  const confirmar = page.getByRole("alertdialog")
  await confirmar.getByRole("button", { name: "Agora não" }).click()
  await expect(confirmar).toHaveCount(0)
  await page.getByRole("button", { name: `Mudar para ${CIDADE_NOVA}` }).click()
  await confirmar.getByRole("button", { name: "Mudar de cidade" }).click()
  await expect(page.getByRole("heading", { name: CIDADE_NOVA, level: 1 })).toBeVisible()
  await expect(page.getByText(`${CIDADE_NOVA} está começando`)).toBeVisible()

  // A cidade antiga sai das abas, e a página não oferece uma segunda troca.
  await page.goto("/app/comunidade")
  await expect(page.getByText(deManaus)).toHaveCount(0)
  await page.goto("/app/voce?opcao=cidade")
  await expect(page.getByRole("heading", { name: "Você saiu de Manaus" })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Mudar para/ })).toHaveCount(0)

  // Quem ficou em Manaus vê o anúncio de Manaus; quem saiu lê pela consulta, sem contato.
  const outra = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "cidade-ficou",
  })
  try {
    const titulo = textoUnico("Estante sintética")
    await criarAnuncio(outra.page, { titulo, comFoto: false })
    await page.getByRole("button", { name: "Ver Manaus" }).click()
    await expect(page.getByRole("button", { name: "Vou me mudar para cá" })).toHaveCount(0)
    await page.getByRole("button", { name: new RegExp(titulo) }).click()
    await expect(page.getByRole("heading", { name: titulo }).first()).toBeVisible()
  } finally {
    await outra.context.close()
  }
})
