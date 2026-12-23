import { expect, test } from "@playwright/test"
import {
  CIDADE_RIO,
  criarPersona,
  criarPersonaEmOutroContexto,
  lerCorpoDaApi,
  registrarDiagnosticoDeFalha,
  telefoneSintetico,
  textoUnico,
} from "./apoio"

registrarDiagnosticoDeFalha()

test("criar a página do negócio, telefone privado e público, e a visibilidade por cidade", async ({
  page,
  browser,
  baseURL,
}) => {
  await criarPersona(page, baseURL, { prefixo: "meu-negocio" })
  const nome = textoUnico("Oficina 11a")

  await page.goto("/app/meu-negocio")
  await expect(page.getByRole("heading", { name: "Crie sua página de negócio" })).toBeVisible()
  await page.getByLabel("Nome do negócio").fill(nome)
  await page.getByLabel("Categoria").selectOption("assistencia_tecnica")
  await page.getByLabel("Descrição").fill("Conserto de eletrodomésticos na cidade.")
  await page.getByRole("button", { name: "Criar minha página" }).click()
  await expect(page.getByText("Sua página de negócio foi criada.")).toBeVisible()
  await expect(page.getByText("Página criada", { exact: true })).toBeVisible()

  const minhaFicha = (await lerCorpoDaApi(page, "/api/app/negocio")) as {
    negocio: { id: string } | null
  }
  const negocioId = minhaFicha.negocio?.id
  if (negocioId === undefined) throw new Error("A página criada não veio na leitura do negócio.")

  const telefone = telefoneSintetico()
  const digitos = telefone.replace(/\D/g, "")
  await page.locator('[data-linha="telefone"] button').click()
  await page.getByLabel("Telefone de contato").fill(telefone)
  const interruptor = page.getByRole("switch", { name: "Mostrar o telefone na página" })
  await expect(interruptor).toHaveAttribute("aria-checked", "false")
  await page.getByRole("button", { name: "Salvar telefone" }).click()
  await expect(page.getByText("Telefone salvo.", { exact: true })).toBeVisible()
  await expect(page.locator('[data-linha="telefone"] button')).toBeVisible()

  const daCidade = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "meu-negocio-cidade",
  })
  try {
    await daCidade.page.goto(`/app/negocio/${negocioId}`)
    await expect(daCidade.page.getByRole("heading", { name: nome, level: 1 })).toBeVisible()
    await expect(daCidade.page.getByText("Este negócio ainda não informou telefone.")).toBeVisible()
    const privada = (await lerCorpoDaApi(daCidade.page, `/api/app/negocios/${negocioId}`)) as {
      negocio: { telefone: string | null }
    }
    expect(privada.negocio.telefone, "o telefone privado não sai para outra conta").toBeNull()

    await page.locator('[data-linha="telefone"] button').click()
    await expect(page.getByLabel("Telefone de contato")).toHaveValue(telefone)
    const publico = page.getByRole("switch", { name: "Mostrar o telefone na página" })
    await publico.click()
    await expect(publico).toHaveAttribute("aria-checked", "true")
    await page.getByRole("button", { name: "Salvar telefone" }).click()
    await expect(page.locator('[data-linha="telefone"] button')).toBeVisible()

    await daCidade.page.reload()
    await expect(daCidade.page.getByRole("heading", { name: nome, level: 1 })).toBeVisible()
    await expect(daCidade.page.getByText(telefone, { exact: true })).toBeVisible()
    const publica = (await lerCorpoDaApi(daCidade.page, `/api/app/negocios/${negocioId}`)) as {
      negocio: { telefone: string | null }
    }
    expect(publica.negocio.telefone).not.toBeNull()
    expect(String(publica.negocio.telefone).replace(/\D/g, "")).toContain(digitos)
  } finally {
    await daCidade.context.close()
  }

  const outraCidade = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "meu-negocio-fora",
    cidade: CIDADE_RIO,
  })
  try {
    await outraCidade.page.goto(`/app/negocio/${negocioId}`)
    await expect(outraCidade.page.getByText("Negócio indisponível", { exact: true })).toBeVisible()
    await expect(outraCidade.page.getByText(telefone, { exact: true })).toHaveCount(0)
    const resposta = await outraCidade.page.request.get(`/api/app/negocios/${negocioId}`)
    expect(resposta.status(), "outra cidade não enxerga a ficha").toBe(404)
    expect(await resposta.text()).not.toContain(digitos)
  } finally {
    await outraCidade.context.close()
  }
})
