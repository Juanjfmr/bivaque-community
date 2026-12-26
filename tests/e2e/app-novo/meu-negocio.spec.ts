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
  await expect(page.getByRole("heading", { name: "Qual é o seu negócio?" })).toBeVisible()
  await page.getByLabel("Buscar meu negócio").fill(nome)
  await page.getByRole("button", { name: /^Incluir “|^Meu negócio não está aqui/ }).click()
  await expect(page.getByLabel("Nome do negócio")).toHaveValue(nome)
  await expect(page.getByRole("heading", { name: "Crie sua página de negócio" })).toBeVisible()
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
    await expect(daCidade.page.getByRole("button", { name: "Sem telefone" })).toBeDisabled()
    await expect(daCidade.page.getByRole("button", { name: "Chamar no WhatsApp" })).toHaveCount(0)
    const privada = (await lerCorpoDaApi(daCidade.page, `/api/app/negocios/${negocioId}`)) as {
      negocio: { telefone: string | null }
    }
    // Pausa, como atende e pagamento: quem é dono avisa, a outra família lê na página.
    await page.getByRole("switch", { name: "Hoje não atendo" }).click()
    await expect(page.getByText("Aviso no ar até o fim do dia.", { exact: true })).toBeVisible()
    await page.locator('[data-linha="atendimento"] button').click()
    await page.getByRole("button", { name: "Dá garantia" }).click()
    await page.getByRole("button", { name: "Salvar", exact: true }).click()
    await expect(page.locator('[data-linha="atendimento"]')).toContainText("Dá garantia")
    await page.locator('[data-linha="pagamento"] button').click()
    await page.getByRole("button", { name: "Pix", exact: true }).click()
    await page.getByRole("button", { name: "Salvar", exact: true }).click()
    await expect(page.locator('[data-linha="pagamento"]')).toContainText("Pix")
    await daCidade.page.reload()
    // No computador a lista ao lado traz também os avisos de outros negócios: vale o da ficha.
    const avisoDaFicha = daCidade.page.locator(
      'span:text-is("Não atende hoje"):not([data-lista] span)',
    )
    await expect(avisoDaFicha).toBeVisible()
    await expect(daCidade.page.getByText("Dá garantia", { exact: true })).toBeVisible()
    const alheia = await daCidade.page.request.patch("/api/app/negocio/atendimento", {
      headers: { origin: new URL(page.url()).origin },
      data: { hojeNaoAtendo: false },
    })
    expect(alheia.ok(), "quem não tem página não muda aviso nenhum").toBe(false)
    await page.getByRole("switch", { name: "Hoje não atendo" }).click()
    await expect(page.getByText("Aviso retirado.", { exact: true })).toBeVisible()
    await daCidade.page.reload()
    await expect(daCidade.page.getByText("Dá garantia", { exact: true })).toBeVisible()
    await expect(avisoDaFicha).toHaveCount(0)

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
    // Com um número só, a ficha não o escreve (F07): o contato sai pelo botão e pelo menu.
    await expect(daCidade.page.getByText("Este negócio ainda não informou telefone.")).toHaveCount(
      0,
    )
    await daCidade.context.route("https://wa.me/**", (rota) =>
      rota.fulfill({ contentType: "text/html", body: "conversa simulada" }),
    )
    const conversa = daCidade.context.waitForEvent("request", {
      predicate: (pedido) => new URL(pedido.url()).hostname === "wa.me",
    })
    await daCidade.page.getByRole("button", { name: "Chamar no WhatsApp" }).click()
    expect(new URL((await conversa).url()).pathname, "o botão chama o número publicado").toBe(
      `/55${digitos}`,
    )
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
