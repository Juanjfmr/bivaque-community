import { expect, test } from "@playwright/test"
import {
  COMUNIDADE_VILA_AJURICABA,
  criarPersona,
  lerCorpoDaApi,
  registrarDiagnosticoDeFalha,
  telefoneSintetico,
  textoUnico,
} from "./apoio"

registrarDiagnosticoDeFalha()

test("lista de negócios abre a ficha, salva, indica e sugere um negócio", async ({
  page,
  baseURL,
}) => {
  // A Climatiza Manaus (seed) só é visível para membros aprovados da Vila Ajuricaba.
  await criarPersona(page, baseURL, {
    prefixo: "negocios",
    comunidade: COMUNIDADE_VILA_AJURICABA,
  })

  await page.goto("/app/negocios")
  await expect(
    page.getByRole("heading", { name: /Negócios|Veja o trabalho/, level: 1 }),
  ).toBeVisible()
  const linha = page.getByRole("button", { name: /Climatiza Manaus/ }).first()
  await expect(linha).toBeVisible()
  await linha.click()
  await expect(page).toHaveURL(/\/app\/negocio\/[0-9a-f-]+/)
  await expect(page.getByRole("heading", { name: "Climatiza Manaus", level: 1 })).toBeVisible()

  const salvar = page.waitForResponse(
    (resposta) =>
      resposta.request().method() === "POST" &&
      /\/api\/app\/negocios\/[0-9a-f-]+\/salvo/.test(resposta.url()) &&
      resposta.ok(),
  )
  await page.getByRole("button", { name: "Salvar", exact: true }).last().click()
  await salvar
  await expect(page.getByRole("button", { name: "Remover dos salvos" }).last()).toBeVisible()

  // Compartilhar mostra o cartão antes e copia o texto com o link, sem telefone.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true })
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (texto: string) => {
          document.documentElement.dataset["copiado"] = texto
        },
      },
      configurable: true,
    })
  })
  await page.getByRole("button", { name: "Compartilhar", exact: true }).first().click()
  const folha = page.getByRole("dialog").filter({ hasText: "Confira a prévia antes de enviar." })
  await expect(folha.getByRole("article", { name: "Prévia do cartão" })).toContainText(
    "Climatiza Manaus",
  )
  await expect(folha.getByRole("button", { name: "Compartilhar pelo aparelho" })).toHaveCount(0)
  await folha.getByRole("button", { name: "Copiar texto e link" }).click()
  await expect(folha).toHaveCount(0)
  const copiado = await page.evaluate(() => document.documentElement.dataset["copiado"] ?? "")
  expect(copiado).toMatch(/Climatiza Manaus .*\/app\/negocio\/[0-9a-f-]+$/)
  expect(copiado.replace(/https?:\S+/, "")).not.toMatch(/\d{4}/)

  await page.getByRole("button", { name: "Já usei, indico", exact: true }).click()
  const nota = textoUnico("Instalou o ar-condicionado no prazo e cobrou o combinado:")
  await page
    .getByPlaceholder("O que fizeram, se cumpriram o combinado, se voltaria a chamar")
    .fill(nota)
  await page.getByRole("dialog").getByRole("button", { name: "Indicar", exact: true }).click()
  await expect(page.getByText("Indicação registrada.", { exact: true })).toBeVisible()
  await expect(page.getByText(/^\d+ (família indica|famílias indicam)$/).first()).toBeVisible()
  await expect(page.getByText("Você indicou. Obrigado por ajudar outras famílias.")).toBeVisible()
  await expect(page.getByText("Sua nota aparece sem seu nome", { exact: true })).toBeVisible()

  await page.goto("/app/negocios")
  await page.getByRole("button", { name: "Sugerir um negócio" }).click()
  await page.waitForURL(/\/app\/negocios\/sugerir/)
  await expect(page.getByRole("heading", { name: "Sugerir novo negócio" })).toBeVisible()
  await expect(page.getByText("A gente confere antes de publicar", { exact: false })).toBeVisible()
  await expect(
    page.getByText("Use o telefone do negócio, não o pessoal", { exact: false }),
  ).toBeVisible()
  // Até 1000 px de largura é uma folha por cima de Negócios; no computador, uma página.
  const larguraDaTela = page.viewportSize()?.width ?? 0
  const folhaDaSugestao = page.getByRole("dialog", { name: "Sugerir novo negócio" })
  await expect(folhaDaSugestao).toHaveCount(larguraDaTela < 1000 ? 1 : 0)

  const nome = textoUnico("Padaria 11a")
  // Enviar pela metade leva ao primeiro erro, mesmo com o botão no fim da rolagem.
  await page.getByLabel("Nome do negócio").fill(nome)
  await page.getByRole("button", { name: "Enviar sugestão" }).click()
  await expect(page.getByText("Informe um telefone válido.", { exact: true })).toBeInViewport()
  await expect(page.getByText("Escolha uma categoria.", { exact: true })).toBeVisible()
  // Fechar volta para Negócios; abrir de novo traz o rascunho, sem o número.
  const fechar = larguraDaTela < 1000 ? "Fechar" : "Voltar"
  await page.getByRole("button", { name: fechar, exact: true }).click()
  await page.waitForURL(/\/app\/negocios$/)
  await page.getByRole("button", { name: "Sugerir um negócio" }).click()
  await expect(page.getByLabel("Nome do negócio")).toHaveValue(nome)
  await expect(page.getByText("Rascunho salvo, sem o número", { exact: true })).toBeVisible()

  // O contato digitado de uma vez já vira o cartão; o número não volta para o campo.
  await page.getByLabel("Telefone ou contato copiado do WhatsApp").fill(telefoneSintetico())
  await expect(page.getByRole("button", { name: "Tirar o contato" })).toBeVisible()
  await page.getByLabel("Categoria", { exact: true }).selectOption("alimentacao")
  await page.getByLabel("Bairro", { exact: true }).fill("Centro")
  await page.getByRole("button", { name: "Enviar sugestão" }).click()

  await expect(page.getByRole("heading", { name: "Recebemos sua sugestão" })).toBeInViewport()
  await expect(page.getByText(nome, { exact: true })).toBeVisible()
  await expect(page.getByText("Recebida", { exact: true }).first()).toBeVisible()
})

test("achar o próprio negócio, pedir para assumir, corrigir e pedir remoção", async ({
  page,
  baseURL,
}) => {
  await criarPersona(page, baseURL, {
    prefixo: "assumir",
    comunidade: COMUNIDADE_VILA_AJURICABA,
  })
  // O pedido tem cota por endereço de rede, somada entre todos os testes: aqui só o corpo
  // enviado é conferido; a rota e a RPC têm as provas delas.
  const pedidos: unknown[] = []
  await page.route("**/api/app/negocios/*/reivindicacao", async (rota) => {
    pedidos.push(rota.request().postDataJSON())
    await rota.fulfill({ status: 202, json: { recebido: true } })
  })

  await page.goto("/app/meu-negocio")
  await expect(page.getByRole("heading", { name: "Qual é o seu negócio?" })).toBeVisible()
  await page.getByLabel("Buscar meu negócio").fill("Climatiza")
  await page
    .getByRole("button", { name: /Climatiza Manaus/ })
    .first()
    .click()
  await expect(page).toHaveURL(/\/app\/negocio\/[0-9a-f-]+/)

  // A ficha já abre em "É seu negócio?": é pedido para análise, ninguém vira dono na hora.
  const folha = page.getByRole("dialog")
  await folha.getByRole("button", { name: /Assumir negócio/ }).click()
  await folha.getByLabel("Como falar com você").fill("pessoa@exemplo.test")
  await folha.getByRole("button", { name: "Enviar pedido para análise" }).click()
  await expect(page.getByText(/Pedido enviado\. A equipe fala com você/)).toBeVisible()
  await expect(page.getByRole("button", { name: /É seu negócio\?/ })).toBeVisible()

  await page.getByRole("button", { name: /É seu negócio\?/ }).click()
  await folha.getByRole("button", { name: /Corrigir informação/ }).click()
  await folha.getByLabel("O que precisa mudar?").fill("Agora só atende aos sábados.")
  const correcao = page.waitForResponse(/\/relatos$/)
  await folha.getByRole("button", { name: "Enviar correção" }).click()
  expect((await correcao).ok()).toBe(true)
  await expect(page.getByText("Correção enviada para análise.", { exact: true })).toBeVisible()

  await page.getByRole("button", { name: /É seu negócio\?/ }).click()
  await folha.getByRole("button", { name: /Pedir remoção/ }).click()
  const remover = folha.getByRole("button", { name: "Pedir remoção" })
  await expect(remover).toBeDisabled()
  await folha.getByText("O negócio está duplicado", { exact: true }).click()
  await folha.getByLabel("Como falar com você").fill("pessoa@exemplo.test")
  await remover.click()
  await page.getByRole("button", { name: "Enviar pedido", exact: true }).click()
  await expect(page.getByText(/A gente confere antes de tirar o negócio/)).toBeVisible()
  expect(pedidos).toEqual([
    { tipo: "assumir", contato: "pessoa@exemplo.test", mensagem: "" },
    {
      tipo: "remover",
      contato: "pessoa@exemplo.test",
      mensagem: "Motivo: O negócio está duplicado",
    },
  ])
  await page.reload()
  await expect(page.getByRole("heading", { name: "Climatiza Manaus", level: 1 })).toBeVisible()
})

test("indicar em cartões conta uma vez, desfaz e não guarda o que foi pulado", async ({
  page,
  baseURL,
}) => {
  await criarPersona(page, baseURL, { prefixo: "indicar" })
  const minhas = async () =>
    ((await lerCorpoDaApi(page, "/api/app/voce/indicacoes")) as { indicacoes: unknown[] })
      .indicacoes.length
  const escritas: string[] = []
  page.on("request", (pedido) => {
    if (pedido.method() !== "GET" && pedido.url().includes("/api/app/"))
      escritas.push(new URL(pedido.url()).pathname)
  })
  await page.goto("/app/indicar")
  await expect(page.getByRole("heading", { name: "Já usou algum destes?" })).toBeVisible()
  const cartao = page.getByRole("button", { name: /^Ver a página de / })
  const primeiro = await cartao.first().getAttribute("aria-label")

  escritas.length = 0
  await page.getByRole("button", { name: "Não usei" }).click()
  await expect(page.getByRole("button", { name: primeiro ?? "" })).toHaveCount(0)
  expect(escritas, "pular não chama o servidor").toEqual([])

  await page.getByRole("button", { name: "Já usei, indico" }).click()
  await expect(page.getByText(/^Você indicou .+\.$/)).toBeVisible()
  await expect(page.getByText("1 negócio indicado agora")).toBeAttached()
  expect(await minhas()).toBe(1)
  await page.getByRole("button", { name: "Desfazer" }).click()
  await expect(page.getByText("Indicação retirada.")).toBeVisible()
  expect(await minhas()).toBe(0)
})
