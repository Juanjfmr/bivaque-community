import { expect, test } from "@playwright/test"
import {
  abrirInteresse,
  criarAnuncio,
  criarPersona,
  criarPersonaEmOutroContexto,
  publicarPergunta,
  registrarDiagnosticoDeFalha,
  responderPergunta,
  textoUnico,
} from "./apoio"

registrarDiagnosticoDeFalha()

test("editar perfil, bloquear e a pessoa sumir dos avisos, ajuda enviada e pedir exclusão", async ({
  page,
  browser,
  baseURL,
}) => {
  await criarPersona(page, baseURL, { prefixo: "voce-a" })

  // Editar perfil: o nome novo aparece no resumo do Você.
  await page.goto("/app/voce?opcao=editar")
  await expect(page.getByRole("heading", { name: "Editar perfil" })).toBeVisible()
  const nomeEditado = textoUnico("Nome 11a")
  await page.getByLabel("Nome de exibição").fill(nomeEditado)
  await page.getByLabel("Apresentação").fill("Perfil atualizado pela jornada 11a.")
  const bairro = page.locator("select#perfil-bairro")
  await expect(bairro).toBeVisible()
  // CEP simulado: nenhuma chamada sai para o serviço de verdade.
  await page.route("**/api/app/cep", (rota) =>
    rota.fulfill({ json: { estado: "achado", bairro: "Flores" } }),
  )
  await page.getByRole("button", { name: "Preencher pelo CEP" }).click()
  await page.getByLabel("CEP, para achar o bairro").fill("69000-000")
  await expect(page.getByText("Achado pelo CEP", { exact: true })).toBeVisible()
  await expect(bairro).toHaveValue("Flores")
  await bairro.selectOption("Centro")
  await expect(page.getByText("Achado pelo CEP", { exact: true })).toHaveCount(0)
  await bairro.selectOption("Flores")
  await page.getByRole("button", { name: "Salvar alterações" }).click()
  await expect(page.getByText("Perfil atualizado.", { exact: true })).toBeVisible()
  await page.goto("/app/voce")
  await expect(page.getByRole("heading", { name: nomeEditado, level: 1 })).toBeVisible()
  await expect(page.getByText(/Flores, Manaus/).first()).toBeVisible()

  // O bairro também pode ser apagado, e a tela deixa de mostrá-lo.
  await page.goto("/app/voce?opcao=editar")
  await expect(bairro).toHaveValue("Flores")
  await bairro.selectOption("")
  await page.getByRole("button", { name: "Salvar alterações" }).click()
  await expect(page.getByText("Perfil atualizado.", { exact: true })).toBeVisible()
  await page.goto("/app/voce")
  await expect(page.getByRole("heading", { name: nomeEditado, level: 1 })).toBeVisible()
  await expect(page.getByText(/Flores/)).toHaveCount(0)

  // A tela só descreve o que o servidor devolve às outras famílias.
  await page.goto("/app/voce?opcao=privacidade")
  await expect(page.getByRole("heading", { name: "O que as outras famílias veem" })).toBeVisible()
  await expect(page.getByText(/Não aparecem para ninguém/)).toBeVisible()

  const outra = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "voce-b",
  })
  try {
    // A pergunta da conta A respondida por B gera o aviso que o bloqueio deve cortar.
    const perguntaId = await publicarPergunta(page, textoUnico("Onde achar chaveiro no Centro?"))
    await responderPergunta(
      outra.page,
      perguntaId,
      textoUnico("A chavearia da rua principal atende bem:"),
    )

    // A conversa entre as duas contas vem do interesse de B no anúncio de A.
    const anuncioId = await criarAnuncio(page, {
      titulo: textoUnico("Mesa de escritório"),
      comFoto: false,
    })
    const conversaId = await abrirInteresse(outra.page, anuncioId)

    // Contribuições em abas: excluir o desapego pede confirmação e tira só ele.
    const descartavel = textoUnico("Luminária de leitura")
    await criarAnuncio(page, { titulo: descartavel, comFoto: false })
    await page.goto("/app/voce?opcao=contribuicoes&aba=desapegos")
    const cartao = page.getByRole("article").filter({ hasText: descartavel })
    await cartao.getByRole("button", { name: "Excluir", exact: true }).click()
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Excluir", exact: true })
      .click()
    await expect(page.getByText("Desapego excluído.", { exact: true })).toBeVisible()
    await expect(page.getByText(descartavel, { exact: true })).toHaveCount(0)

    await page.goto("/app/avisos")
    await expect(page.getByRole("heading", { name: "Notificações", exact: true })).toBeVisible()
    await expect(
      page.getByText(`${outra.persona.nome} respondeu à sua pergunta`, {
        exact: true,
      }),
    ).toBeVisible()

    await page.goto("/app/conversas")
    await page
      .getByRole("button", { name: new RegExp(outra.persona.nome) })
      .first()
      .click()
    await page.waitForURL(new RegExp(`/app/conversa/${conversaId}`))
    await page.getByRole("button", { name: "Opções da conversa" }).click()
    await page.getByRole("menuitem", { name: `Bloquear ${outra.persona.nome}` }).click()
    await expect(
      page.getByText(
        `Você bloqueou ${outra.persona.nome}. A conversa fica fechada nos dois sentidos.`,
      ),
    ).toBeVisible()
    await expect(
      page.getByText(`Você bloqueou ${outra.persona.nome}`, { exact: true }),
    ).toBeVisible()

    await page.goto("/app/bloqueados")
    await expect(page.getByRole("heading", { name: "Pessoas bloqueadas" })).toBeVisible()
    await expect(page.getByText(outra.persona.nome)).toBeVisible()

    await page.goto("/app/avisos")
    await expect(page.getByRole("heading", { name: "Notificações", exact: true })).toBeVisible()
    await expect(page.getByText(/respondeu à sua pergunta/)).toHaveCount(0)
    await expect(page.getByText("Nenhum aviso por enquanto")).toBeVisible()
  } finally {
    await outra.context.close()
  }

  // Ajuda enviada pela conta: sem contato, a resposta chega nos avisos.
  await page.goto("/app/voce?opcao=ajuda")
  await expect(page.getByRole("heading", { name: "Ajuda", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Falar com a gente" }).click()
  await expect(page.getByRole("heading", { name: "Falar com a gente" })).toBeVisible()
  await page.getByText("Dúvida ou sugestão", { exact: true }).click()
  await page.getByLabel("O que aconteceu?").fill(textoUnico("Dúvida sintética sobre a jornada"))
  await page.getByRole("button", { name: "Enviar", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Mensagem enviada" })).toBeVisible()

  // Pedir exclusão da conta: o app não oferece cancelar o pedido.
  await page.goto("/app/voce?opcao=conta")
  await page.getByRole("button", { name: "Excluir conta" }).click()
  await page.waitForURL(/\/apagar-conta/)
  await expect(page.getByRole("heading", { name: "Excluir conta" })).toBeVisible()
  await page.getByLabel("Digite APAGAR para confirmar").fill("APAGAR")
  const apagar = page.getByRole("button", { name: "Excluir conta" })
  await expect(apagar).toBeEnabled()
  await apagar.click()
  await expect(page.getByRole("heading", { name: "Pedido registrado" })).toBeVisible()
})
