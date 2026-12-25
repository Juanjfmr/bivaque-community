import { expect, test } from "@playwright/test"
import {
  abrirInteresse,
  criarAnuncio,
  criarPersona,
  criarPersonaEmOutroContexto,
  lerCorpoDaApi,
  marca,
  publicarPergunta,
  registrarDiagnosticoDeFalha,
  textoUnico,
} from "./apoio"

registrarDiagnosticoDeFalha()

const CPF_FORMATADO = /\d{3}\.\d{3}\.\d{3}-\d{2}/

type Afiliacao = Readonly<{
  armedForce: string | null
  om: string | null
  armedForceVisible: boolean
  omVisible: boolean
}>

function afirmarSemDadosPrivados(texto: string, om: string): void {
  const minusculo = texto.toLowerCase()
  expect(texto, "a OM não pode aparecer para outra pessoa").not.toContain(om)
  expect(minusculo, "a Força não pode aparecer para outra pessoa").not.toContain("exército")
  expect(minusculo, "a Força não pode aparecer para outra pessoa").not.toContain("exercito")
  expect(minusculo).not.toContain("força armada")
  expect(minusculo).not.toContain("forca armada")
  expect(texto, "CPF não pode aparecer").not.toMatch(CPF_FORMATADO)
  expect(texto).not.toMatch(/"(?:armed_force|armedForce|om)"\s*:\s*"/)
}

test("outra conta não vê Força, OM nem CPF em tela alguma ou na API da jornada", async ({
  page,
  browser,
  baseURL,
}) => {
  const dona = await criarPersona(page, baseURL, {
    prefixo: "privacidade-a",
    nome: `Pessoa ${marca()}`,
  })
  const om = `OM-11A-${marca()}`

  await page.goto("/app/voce?opcao=forca-om")
  await expect(page.getByRole("heading", { name: "Força e unidade" })).toBeVisible()
  await page.getByLabel("Força Armada").selectOption("exercito")
  await page.getByRole("textbox", { name: "Unidade (OM)" }).fill(om)
  await page.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(page.getByText("Força e unidade salvas.", { exact: true })).toBeVisible()

  const minha = (await lerCorpoDaApi(page, "/api/app/voce/afiliacao")) as {
    afiliacao: Afiliacao
  }
  expect(minha.afiliacao, "os dados existem para a própria dona").toEqual({
    armedForce: "exercito",
    om,
    armedForceVisible: false,
    omVisible: false,
  })

  const titulo = textoUnico("Onde consigo uma banca de jornal?")
  const perguntaId = await publicarPergunta(page, titulo)
  const anuncioId = await criarAnuncio(page, {
    titulo: textoUnico("Cadeira de escritório"),
    comFoto: false,
  })

  const visitante = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "privacidade-b",
  })
  try {
    await visitante.page.goto(`/app/pergunta/${perguntaId}`)
    await expect(visitante.page.getByRole("heading", { name: titulo })).toBeVisible()
    const textoDaPergunta = await visitante.page.locator("body").innerText()
    expect(textoDaPergunta, "a autora aparece pelo nome público").toContain(dona.nome)
    afirmarSemDadosPrivados(textoDaPergunta, om)
    afirmarSemDadosPrivados(
      JSON.stringify(await lerCorpoDaApi(visitante.page, `/api/app/perguntas/${perguntaId}`)),
      om,
    )
    afirmarSemDadosPrivados(
      JSON.stringify(await lerCorpoDaApi(visitante.page, `/api/app/membros/${dona.userId}`)),
      om,
    )
    afirmarSemDadosPrivados(
      JSON.stringify(await lerCorpoDaApi(visitante.page, "/api/app/inicio?limite=10")),
      om,
    )

    const afiliacaoDeOutra = (await lerCorpoDaApi(visitante.page, "/api/app/voce/afiliacao")) as {
      afiliacao: Afiliacao
    }
    expect(afiliacaoDeOutra.afiliacao, "outra conta não lê a afiliação da dona").toEqual({
      armedForce: null,
      om: null,
      armedForceVisible: false,
      omVisible: false,
    })

    await visitante.page.goto(`/app/anuncio/${anuncioId}`)
    await expect(
      visitante.page.getByRole("heading", { name: "Cadeira de escritório", exact: false }),
    ).toBeVisible()
    afirmarSemDadosPrivados(await visitante.page.locator("body").innerText(), om)
    afirmarSemDadosPrivados(
      JSON.stringify(await lerCorpoDaApi(visitante.page, `/api/app/mercado/${anuncioId}`)),
      om,
    )

    const conversaId = await abrirInteresse(visitante.page, anuncioId)
    await expect(visitante.page.getByRole("heading", { name: dona.nome, level: 1 })).toBeVisible()
    afirmarSemDadosPrivados(await visitante.page.locator("body").innerText(), om)
    afirmarSemDadosPrivados(
      JSON.stringify(await lerCorpoDaApi(visitante.page, `/api/app/conversas/${conversaId}`)),
      om,
    )
    afirmarSemDadosPrivados(
      JSON.stringify(await lerCorpoDaApi(visitante.page, "/api/app/conversas")),
      om,
    )
  } finally {
    await visitante.context.close()
  }
})
