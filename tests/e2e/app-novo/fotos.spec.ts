import { mkdir } from "node:fs/promises"
import { dirname, join } from "node:path"
import { expect, type Page, type TestInfo, test } from "@playwright/test"
import {
  CPF_SINTETICO,
  criarContaConfirmada,
  criarContaVerificada,
  enderecoSintetico,
  provisionarMembroDescartavel,
} from "../entrada-real-ajuda"
import { signInAsWithPassword } from "../helpers/session"
import {
  abrirInteresse,
  COMUNIDADE_VILA_AJURICABA,
  criarAnuncio,
  criarPersona,
  criarPersonaEmOutroContexto,
  enviarMensagem,
  esperarResposta,
  idDaUrl,
  marca,
  publicarPergunta,
  registrarDiagnosticoDeFalha,
  responderPergunta,
  telefoneSintetico,
  textoUnico,
} from "./apoio"

/**
 * Fotos de todas as telas do app novo (apps/app/src/roteador.tsx), nos três
 * projetos do Playwright: membro com dados sintéticos, conta nova (vazios),
 * visitante sem conta e passos alcançáveis da entrada.
 *
 * Salva em `test-results/fotos/<projeto>/<NN-nome-da-tela>.png` — o CI já sobe
 * `test-results/` como artefato. Antes de cada foto a viewport cresce até o
 * conteúdo rolável caber (limite 4.000 px) e volta ao tamanho do projeto.
 * Uma tela que falhe é registrada pelo nome e não impede as outras: o teste
 * falha no fim com a lista do que não saiu.
 */

registrarDiagnosticoDeFalha()

const TRANSPORTADORA = "a0000000-0000-4000-8000-000000000003"
/** Id semeado da Climatiza Manaus: a rota da ficha só é exercitada como visitante. */
const NEGOCIO_SEMEADO = "30000000-0000-4000-8000-000000000010"
const ALTURA_MAXIMA = 4000
const RAIZ_DAS_FOTOS = join("test-results", "fotos")

type Falha = Readonly<{ nome: string; erro: string }>

function resumoDoErro(erro: unknown): string {
  return (erro instanceof Error ? erro.message : String(erro)).replace(/\s+/g, " ").trim()
}

/** Maior sobra de rolagem vertical entre os contêineres que rolam e o documento. */
async function excedenteRolavel(page: Page): Promise<number> {
  return page.evaluate(() => {
    let maior = 0
    for (const elemento of document.querySelectorAll("*")) {
      if (!(elemento instanceof HTMLElement)) continue
      if (!/(auto|scroll)/.test(getComputedStyle(elemento).overflowY)) continue
      const extra = elemento.scrollHeight - elemento.clientHeight
      if (extra > maior) maior = extra
    }
    const documento = Math.max(
      document.documentElement.scrollHeight - window.innerHeight,
      document.body.scrollHeight - window.innerHeight,
    )
    return Math.max(maior, documento, 0)
  })
}

async function esperarQuadro(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolver) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolver()))
      }),
  )
}

/**
 * A moldura é `h-dvh` com rolagem interna: cresce a altura da viewport até o
 * conteúdo caber (até 4.000 px), fotografa com animações desligadas e restaura.
 */
async function tirarFoto(page: Page, caminho: string): Promise<void> {
  const original = page.viewportSize() ?? { width: 1440, height: 900 }
  try {
    let altura = original.height
    for (let tentativa = 0; tentativa < 4; tentativa += 1) {
      const extra = await excedenteRolavel(page)
      if (extra <= 0) break
      const alvo = Math.min(ALTURA_MAXIMA, altura + extra)
      if (alvo <= altura) break
      altura = alvo
      await page.setViewportSize({ width: original.width, height: altura })
      await esperarQuadro(page)
    }
    await mkdir(dirname(caminho), { recursive: true })
    await page.screenshot({ path: caminho, animations: "disabled" })
  } finally {
    await page.setViewportSize(original)
  }
}

/**
 * Sem esqueleto e sem indicador de carregamento em tela (Esqueleto usa `animate-pulse`).
 * A CSP do app proíbe `eval`, e `waitForFunction` avalia a função no contexto da
 * página; `page.evaluate` roda fora dela, então o intervalo é feito aqui.
 */
async function esperarSemEsqueleto(page: Page): Promise<void> {
  const limite = Date.now() + 20_000
  let terminou = false
  while (!terminou && Date.now() < limite) {
    terminou = await page.evaluate(
      () =>
        document.querySelectorAll(
          "[role='status'][aria-label='Carregando'], [aria-label='Carregando'], .animate-pulse",
        ).length === 0,
    )
    if (!terminou) await page.waitForTimeout(100)
  }
  if (!terminou) throw new Error("A tela continuou carregando depois de 20 s.")
  await page.waitForTimeout(150)
}

async function fotografar(
  page: Page,
  testInfo: TestInfo,
  falhas: Falha[],
  nome: string,
  titulo: string | RegExp | null,
  preparar: () => Promise<void>,
): Promise<void> {
  try {
    await preparar()
    if (titulo !== null) {
      await expect(page.getByRole("heading", { name: titulo }).first()).toBeVisible({
        timeout: 20_000,
      })
    }
    await esperarSemEsqueleto(page)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    await tirarFoto(page, join(RAIZ_DAS_FOTOS, testInfo.project.name, `${nome}.png`))
  } catch (erro) {
    falhas.push({ nome, erro: resumoDoErro(erro) })
  }
}

function afirmarFotos(falhas: readonly Falha[]): void {
  if (falhas.length === 0) return
  const detalhe = falhas.map((item) => `${item.nome}: ${item.erro.slice(0, 240)}`).join(" || ")
  expect(falhas.length, `Fotos que falharam — ${detalhe}`).toBe(0)
}

test("membro: todas as rotas do app com dados sintéticos", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.setTimeout(900_000)
  const falhas: Falha[] = []

  const dona = await criarPersona(page, baseURL, {
    prefixo: "fotos-a",
    nome: `Pessoa ${marca()}`,
    comunidade: COMUNIDADE_VILA_AJURICABA,
  })
  const outra = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "fotos-b",
    nome: `Pessoa ${marca()}`,
  })
  const b = outra.persona
  const paginaB = outra.page

  try {
    // Pergunta respondida pela outra conta: alimenta Pergunta e Avisos.
    const tituloPergunta = textoUnico("Qual eletricista atende no sábado?")
    const perguntaId = await publicarPergunta(page, tituloPergunta, "Centro, de preferência.")
    const respostaB = textoUnico("O eletricista do Centro atendeu bem no sábado:")
    await responderPergunta(paginaB, perguntaId, respostaB)

    // Anúncio com foto + interesse e mensagem da outra conta: Conversas, Conversa e Avisos.
    const tituloAnuncio = textoUnico("Sofá de três lugares")
    const anuncioId = await criarAnuncio(page, {
      titulo: tituloAnuncio,
      descricao: textoUnico("Sofá usado em bom estado, retirada no Centro"),
    })
    const conversaId = await abrirInteresse(paginaB, anuncioId)
    const mensagemB = textoUnico("Ainda está disponível para retirada?")
    // Espera o servidor: navegar antes disso aborta o envio.
    const envio = esperarResposta(paginaB, "POST", "/mensagens", 201)
    await enviarMensagem(paginaB, mensagemB)
    await envio

    // Pergunta e anúncio da outra conta: lista padrão da Comunidade, salvos e denúncia na ficha de outra pessoa.
    const tituloPerguntaB = textoUnico("Indicam chaveiro perto do mercado?")
    const perguntaB = await publicarPergunta(paginaB, tituloPerguntaB)
    const tituloAnuncioB = textoUnico("Cadeira de escritório")
    const anuncioB = await criarAnuncio(paginaB, {
      titulo: tituloAnuncioB,
      descricao: textoUnico("Cadeira giratória usada, retirada no Centro"),
    })

    // Negócio salvo: a Climatiza Manaus só aparece para membro da Vila Ajuricaba.
    await page.goto("/app/negocios")
    await expect(
      page.getByRole("heading", { name: /Negócios|Veja o trabalho/, level: 1 }),
    ).toBeVisible()
    await page
      .getByRole("button", { name: /Climatiza Manaus/ })
      .first()
      .click()
    await page.waitForURL(/\/app\/negocio\/[0-9a-f-]+/)
    const negocioId = idDaUrl(page, /\/app\/negocio\/([0-9a-f-]+)/)
    await expect(page.getByRole("heading", { name: "Climatiza Manaus", level: 1 })).toBeVisible()
    const salvarNegocio = page.waitForResponse(
      (resposta) =>
        resposta.request().method() === "POST" &&
        /\/api\/app\/negocios\/[0-9a-f-]+\/salvo/.test(resposta.url()) &&
        resposta.ok(),
    )
    await page.getByRole("button", { name: "Salvar", exact: true }).last().click()
    await salvarNegocio
    await expect(page.getByRole("button", { name: "Remover dos salvos" }).last()).toBeVisible()

    // Referência do Guia salva.
    await page.goto("/app/guia")
    await expect(page.getByRole("heading", { name: "Guia da cidade" })).toBeVisible()
    await page
      .getByRole("button", { name: /Transportadora Ajuricaba/ })
      .first()
      .click()
    await page.waitForURL(new RegExp(`/app/guia/${TRANSPORTADORA}`))
    await expect(page.getByRole("heading", { name: "Transportadora Ajuricaba" })).toBeVisible()
    const salvarGuia = page.waitForResponse(
      (resposta) =>
        resposta.request().method() === "PUT" &&
        resposta.url().includes(`/api/app/guia/${TRANSPORTADORA}/salvo`) &&
        resposta.ok(),
    )
    await page.getByRole("button", { name: "Salvar", exact: true }).click()
    await salvarGuia
    await expect(page.getByRole("button", { name: "Remover dos salvos" })).toBeVisible()

    // Pergunta da outra conta salva (seção Perguntas de Salvos).
    await page.goto(`/app/pergunta/${perguntaB}`)
    await expect(page.getByRole("heading", { name: tituloPerguntaB })).toBeVisible()
    const salvarPergunta = page.waitForResponse(
      (resposta) =>
        resposta.request().method() === "PUT" &&
        resposta.url().includes(`/api/app/perguntas/${perguntaB}/salvo`) &&
        resposta.ok(),
    )
    await page
      .getByRole("button", { name: `Seguir a pergunta: ${tituloPerguntaB}`, exact: true })
      .first()
      .click()
    await salvarPergunta
    await expect(
      page
        .getByRole("button", { name: `Seguindo a pergunta: ${tituloPerguntaB}`, exact: true })
        .first(),
    ).toBeVisible()

    // Anúncio da outra conta salvo (seção Desapegos de Salvos).
    await page.goto(`/app/anuncio/${anuncioB}`)
    await expect(page.getByRole("heading", { name: tituloAnuncioB })).toBeVisible()
    const salvarAnuncio = page.waitForResponse(
      (resposta) =>
        resposta.request().method() === "POST" &&
        resposta.url().includes(`/api/app/mercado/${anuncioB}/salvo`) &&
        resposta.ok(),
    )
    await page.getByRole("button", { name: "Salvar", exact: true }).first().click()
    await salvarAnuncio
    await expect(page.getByRole("button", { name: "Remover dos salvos" }).first()).toBeVisible()

    // Página do próprio negócio criada pela tela.
    await page.goto("/app/meu-negocio")
    await page.getByRole("button", { name: "Meu negócio não está aqui" }).click()
    await expect(page.getByRole("heading", { name: "Crie sua página de negócio" })).toBeVisible()
    await page.getByLabel("Nome do negócio").fill(textoUnico("Oficina Sintética"))
    await page.getByLabel("Categoria").selectOption("assistencia_tecnica")
    await page.getByLabel("Descrição").fill("Conserto de eletrodomésticos na cidade.")
    await page.getByRole("button", { name: "Criar minha página" }).click()
    await expect(page.getByText("Página criada", { exact: true })).toBeVisible()

    // Um passo da Minha Mudança concluído.
    await page.goto("/app/mudanca")
    const passoMudanca = page.getByRole("checkbox", { name: "Fechar o frete e a descarga" })
    await expect(passoMudanca).toBeVisible()
    const gravacaoMudanca = page.waitForResponse(
      (resposta) =>
        resposta.request().method() === "PATCH" &&
        resposta.url().includes("/api/app/mudanca") &&
        resposta.ok(),
    )
    await passoMudanca.click()
    await expect(passoMudanca).toBeChecked()
    await gravacaoMudanca

    // Sugestão de negócio enviada (aparece em Minhas sugestões e em Contribuições).
    await page.goto("/app/negocios/sugerir")
    await expect(
      page.getByRole("heading", { name: "Sugerir novo negócio", level: 1 }),
    ).toBeVisible()
    await expect(page.getByText("Manaus", { exact: true }).first()).toBeVisible()
    await page.getByLabel("Nome do negócio").fill(textoUnico("Padaria Sintética"))
    await page.getByLabel("Categoria").selectOption("alimentacao")
    await page.getByLabel("Bairro").fill("Centro")
    await page.getByLabel("Telefone ou contato copiado do WhatsApp").fill(telefoneSintetico())
    await page.getByRole("button", { name: "Enviar sugestão" }).click()
    await expect(page.getByRole("heading", { name: "Recebemos sua sugestão" })).toBeVisible()

    await fotografar(
      page,
      testInfo,
      falhas,
      "62-sugestao-recebida",
      "Recebemos sua sugestão",
      async () => undefined,
    )

    await fotografar(page, testInfo, falhas, "01-explorar", "Manaus", async () => {
      await page.goto("/app")
    })
    await fotografar(page, testInfo, falhas, "02-inicio", "Manaus", async () => {
      await page.goto("/app/inicio")
    })
    await fotografar(page, testInfo, falhas, "03-busca", null, async () => {
      const resposta = page.waitForResponse(
        (r) => r.request().method() === "GET" && r.url().includes("/api/app/busca") && r.ok(),
        { timeout: 20_000 },
      )
      await page.goto("/app/busca?q=eletricista")
      await resposta
      await expect(page.getByRole("searchbox", { name: "Buscar em tudo" })).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "04-comunidade", "Comunidade", async () => {
      await page.goto("/app/comunidade")
      await expect(page.getByText(tituloPerguntaB, { exact: true }).first()).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "05-comunidade-desapegos", "Comunidade", async () => {
      await page.goto("/app/comunidade?aba=desapegos")
      await expect(page.getByText(tituloAnuncio, { exact: false }).first()).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "06-pergunta", tituloPergunta, async () => {
      await page.goto(`/app/pergunta/${perguntaId}`)
      await expect(page.getByText(respostaB, { exact: true })).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "07-pergunta-opcoes", tituloPergunta, async () => {
      await page.goto(`/app/pergunta/${perguntaId}`)
      await page.getByRole("button", { name: "Opções da pergunta" }).click()
      await expect(page.getByRole("menuitem", { name: "Editar pergunta" })).toBeVisible()
    })
    await fotografar(
      page,
      testInfo,
      falhas,
      "08-pergunta-editar-folha",
      "Editar pergunta",
      async () => {
        await page.goto(`/app/pergunta/${perguntaId}`)
        await page.getByRole("button", { name: "Opções da pergunta" }).click()
        await page.getByRole("menuitem", { name: "Editar pergunta" }).click()
        await expect(page.locator("[data-folha]")).toBeVisible()
      },
    )
    await fotografar(page, testInfo, falhas, "09-perguntar", "Fazer uma pergunta", async () => {
      await page.goto("/app/perguntar")
    })
    await fotografar(
      page,
      testInfo,
      falhas,
      "10-negocios",
      /Negócios|Veja o trabalho/,
      async () => {
        await page.goto("/app/negocios")
        await expect(page.getByRole("button", { name: /Climatiza Manaus/ }).first()).toBeVisible()
      },
    )
    await fotografar(page, testInfo, falhas, "11-negocio-ficha", "Climatiza Manaus", async () => {
      await page.goto(`/app/negocio/${negocioId}`)
      await expect(page.getByRole("button", { name: "Remover dos salvos" }).first()).toBeVisible()
    })
    await fotografar(
      page,
      testInfo,
      falhas,
      "12-negocios-sugerir",
      "Sugerir novo negócio",
      async () => {
        await page.goto("/app/negocios/sugerir")
        await expect(page.getByText("Manaus", { exact: true }).first()).toBeVisible()
      },
    )
    await fotografar(page, testInfo, falhas, "13-guia", "Guia da cidade", async () => {
      await page.goto("/app/guia")
      await expect(
        page.getByRole("button", { name: /Transportadora Ajuricaba/ }).first(),
      ).toBeVisible()
    })
    await fotografar(
      page,
      testInfo,
      falhas,
      "14-guia-verbete",
      "Transportadora Ajuricaba",
      async () => {
        await page.goto(`/app/guia/${TRANSPORTADORA}`)
        await expect(page.getByRole("button", { name: "Remover dos salvos" }).first()).toBeVisible()
      },
    )
    await fotografar(page, testInfo, falhas, "15-anuncio", tituloAnuncio, async () => {
      await page.goto(`/app/anuncio/${anuncioId}`)
      await expect(page.getByText("Seu anúncio", { exact: true })).toBeVisible()
      // A foto enviada precisa abrir de verdade, não só a ilustração de reserva.
      const foto = page.locator("img").and(page.getByAltText(tituloAnuncio)).first()
      await expect
        .poll(() => foto.evaluate((img) => (img as HTMLImageElement).naturalWidth), {
          timeout: 10_000,
        })
        .toBeGreaterThan(1)
    })
    await fotografar(page, testInfo, falhas, "16-anunciar", "Anunciar um desapego", async () => {
      await page.goto("/app/anunciar")
    })
    await fotografar(page, testInfo, falhas, "17-anuncio-editar", "Editar desapego", async () => {
      await page.goto(`/app/anuncio/${anuncioId}/editar`)
      await expect(page.getByRole("img", { name: "Foto de capa" })).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "18-anuncio-outro", tituloAnuncioB, async () => {
      await page.goto(`/app/anuncio/${anuncioB}`)
      await expect(page.getByRole("button", { name: "Tenho interesse" })).toBeVisible()
    })
    await fotografar(
      page,
      testInfo,
      falhas,
      "19-anuncio-denunciar-folha",
      "O que está errado?",
      async () => {
        await page.goto(`/app/anuncio/${anuncioB}`)
        await page.getByRole("button", { name: "Algo está estranho? Avise a gente" }).click()
        await expect(page.locator("[data-folha]")).toBeVisible()
      },
    )
    await fotografar(page, testInfo, falhas, "20-desapegos-filtros", "Filtros", async () => {
      await page.goto("/app/comunidade?aba=desapegos")
      await page.getByRole("button", { name: "Filtrar" }).click()
      await expect(page.locator("[data-folha]")).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "21-conversas", "Conversas", async () => {
      await page.goto("/app/conversas")
      await expect(page.getByRole("button", { name: new RegExp(b.nome) }).first()).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "22-conversa", b.nome, async () => {
      await page.goto(`/app/conversa/${conversaId}`)
      await expect(page.getByText(mensagemB, { exact: true })).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "23-conversa-menu", b.nome, async () => {
      await page.goto(`/app/conversa/${conversaId}`)
      await page.getByRole("button", { name: "Opções da conversa" }).click()
      await expect(page.getByRole("menuitem", { name: `Bloquear ${b.nome}` })).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "24-avisos", "Avisos", async () => {
      await page.goto("/app/avisos")
      await expect(page.getByText(/enviou uma mensagem direta/).first()).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "25-voce", dona.nome, async () => {
      await page.goto("/app/voce")
    })
    await fotografar(page, testInfo, falhas, "26-voce-editar", "Editar perfil", async () => {
      await page.goto("/app/voce?opcao=editar")
    })
    await fotografar(page, testInfo, falhas, "27-voce-verificacao", "Verificação", async () => {
      await page.goto("/app/voce?opcao=verificacao")
    })
    await fotografar(
      page,
      testInfo,
      falhas,
      "28-voce-contribuicoes",
      "Minhas contribuições",
      async () => {
        await page.goto("/app/voce?opcao=contribuicoes&aba=perguntas")
        await expect(page.getByText(tituloPergunta, { exact: true }).first()).toBeVisible()
      },
    )
    await fotografar(
      page,
      testInfo,
      falhas,
      "29-voce-avisos",
      "Preferências de aviso",
      async () => {
        await page.goto("/app/voce?opcao=avisos")
      },
    )
    await fotografar(page, testInfo, falhas, "30-voce-familia", "Família", async () => {
      await page.goto("/app/voce?opcao=familia")
    })
    await fotografar(page, testInfo, falhas, "31-voce-forca-om", "Força e unidade", async () => {
      await page.goto("/app/voce?opcao=forca-om")
    })
    await fotografar(page, testInfo, falhas, "32-voce-conta", "Conta e privacidade", async () => {
      await page.goto("/app/voce?opcao=conta")
    })
    await fotografar(page, testInfo, falhas, "33-voce-ajuda", "Ajuda", async () => {
      await page.goto("/app/voce?opcao=ajuda")
    })
    await fotografar(
      page,
      testInfo,
      falhas,
      "34-voce-ajuda-folha",
      "Falar com a gente",
      async () => {
        await page.goto("/app/voce?opcao=ajuda")
        await page.getByRole("button", { name: "Falar com a gente" }).click()
        await expect(page.locator("[data-folha]")).toBeVisible()
      },
    )
    await fotografar(page, testInfo, falhas, "35-salvos", "Salvos", async () => {
      await page.goto("/app/salvos")
      await expect(page.getByText("Climatiza Manaus", { exact: true }).first()).toBeVisible()
      await expect(
        page.getByText("Transportadora Ajuricaba", { exact: true }).first(),
      ).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "36-mudanca", "Quando você chega?", async () => {
      await page.goto("/app/mudanca")
      await expect(
        page.getByRole("checkbox", { name: "Fechar o frete e a descarga" }),
      ).toBeChecked()
    })
    await fotografar(
      page,
      testInfo,
      falhas,
      "37-mudanca-mes-folha",
      "Quando você chega?",
      async () => {
        await page.goto("/app/mudanca")
        await page.getByRole("button", { name: "Informar o mês" }).click()
        await expect(page.locator("[data-folha]")).toBeVisible()
      },
    )
    await fotografar(page, testInfo, falhas, "38-meu-negocio", "Meu negócio", async () => {
      await page.goto("/app/meu-negocio")
      await expect(page.getByText("Página criada", { exact: true })).toBeVisible()
    })
    await fotografar(
      page,
      testInfo,
      falhas,
      "39-meu-negocio-ficha",
      "Apresente seu negócio",
      async () => {
        await page.goto("/app/meu-negocio?parte=ficha")
      },
    )
    await fotografar(
      page,
      testInfo,
      falhas,
      "64-meu-negocio-servicos",
      "O que você faz?",
      async () => {
        await page.goto("/app/meu-negocio?parte=servicos")
      },
    )
    await fotografar(
      page,
      testInfo,
      falhas,
      "65-meu-negocio-fotos",
      "Mostre seu trabalho",
      async () => {
        await page.goto("/app/meu-negocio?parte=fotos")
      },
    )
    await fotografar(
      page,
      testInfo,
      falhas,
      "66-meu-negocio-horario",
      "Quando você atende?",
      async () => {
        await page.goto("/app/meu-negocio?parte=horario")
      },
    )
    await fotografar(
      page,
      testInfo,
      falhas,
      "67-meu-negocio-bairros",
      "Em que bairros você atende?",
      async () => {
        await page.goto("/app/meu-negocio?parte=bairros")
      },
    )
    await fotografar(
      page,
      testInfo,
      falhas,
      "68-meu-negocio-telefone",
      "Telefone de contato",
      async () => {
        await page.goto("/app/meu-negocio?parte=telefone")
      },
    )
    await fotografar(page, testInfo, falhas, "40-apagar-conta", "Excluir conta", async () => {
      await page.goto("/app/apagar-conta")
    })
    if ((page.viewportSize()?.width ?? 0) >= 1000) {
      await fotografar(page, testInfo, falhas, "41-menu-criar", null, async () => {
        await page.goto("/app")
        await page.getByRole("button", { name: "Criar" }).click()
        await expect(page.getByRole("menuitem", { name: "Fazer uma pergunta" })).toBeVisible()
      })
    }
    await fotografar(page, testInfo, falhas, "42-bloqueados", "Pessoas bloqueadas", async () => {
      await page.goto(`/app/conversa/${conversaId}`)
      await page.getByRole("button", { name: "Opções da conversa" }).click()
      await page.getByRole("menuitem", { name: `Bloquear ${b.nome}` }).click()
      await expect(
        page.getByText(`Você bloqueou ${b.nome}. A conversa fica fechada nos dois sentidos.`),
      ).toBeVisible()
      await page.goto("/app/bloqueados")
      await expect(page.getByText(b.nome).first()).toBeVisible()
    })
    await fotografar(page, testInfo, falhas, "63-conversa-bloqueada", null, async () => {
      await page.goto(`/app/conversa/${conversaId}`)
      await expect(page.getByRole("status", { name: "Conversa bloqueada" })).toBeVisible()
    })
  } finally {
    await outra.context.close()
  }

  afirmarFotos(falhas)
})

test("conta nova: estados vazios de conversas, avisos, salvos e bloqueados", async ({
  page,
  baseURL,
}, testInfo) => {
  test.setTimeout(240_000)
  const falhas: Falha[] = []
  await criarPersona(page, baseURL, { prefixo: "fotos-vazia" })

  await fotografar(page, testInfo, falhas, "43-conversas-vazia", "Conversas", async () => {
    await page.goto("/app/conversas")
    await expect(page.getByText("Nenhuma conversa ainda", { exact: true })).toBeVisible()
  })
  await fotografar(page, testInfo, falhas, "44-avisos-vazia", "Avisos", async () => {
    await page.goto("/app/avisos")
    await expect(page.getByText("Nenhum aviso ainda", { exact: true })).toBeVisible()
  })
  await fotografar(page, testInfo, falhas, "45-salvos-vazia", "Salvos", async () => {
    await page.goto("/app/salvos")
    await expect(page.getByText(/Você ainda não salvou perguntas/).first()).toBeVisible()
  })
  await fotografar(
    page,
    testInfo,
    falhas,
    "46-bloqueados-vazia",
    "Pessoas bloqueadas",
    async () => {
      await page.goto("/app/bloqueados")
      await expect(page.getByText(/Você não bloqueou ninguém/).first()).toBeVisible()
    },
  )

  afirmarFotos(falhas)
})

test("visitante sem conta: convite nas abas e telas de entrada", async ({ page }, testInfo) => {
  test.setTimeout(300_000)
  const falhas: Falha[] = []
  const avisoVisitante = "Você está vendo sem conta. Crie a sua para perguntar, salvar e indicar."

  await fotografar(
    page,
    testInfo,
    falhas,
    "47-visitante-explorar",
    "Entre para participar",
    async () => {
      await page.goto("/app")
      await expect(page.getByText(avisoVisitante, { exact: true })).toBeVisible()
    },
  )
  await fotografar(
    page,
    testInfo,
    falhas,
    "48-visitante-negocios",
    "Entre para participar",
    async () => {
      await page.goto("/app/negocios")
      await expect(page.getByText(avisoVisitante, { exact: true })).toBeVisible()
    },
  )
  await fotografar(
    page,
    testInfo,
    falhas,
    "49-visitante-ficha",
    "Entre para participar",
    async () => {
      await page.goto(`/app/negocio/${NEGOCIO_SEMEADO}`)
      await expect(page.getByText(avisoVisitante, { exact: true })).toBeVisible()
    },
  )
  await fotografar(
    page,
    testInfo,
    falhas,
    "50-visitante-guia",
    "Entre para participar",
    async () => {
      await page.goto("/app/guia")
    },
  )
  await fotografar(page, testInfo, falhas, "51-visitante-ajuda", "Ajuda", async () => {
    await page.goto("/app/voce?opcao=ajuda")
    await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeVisible()
  })
  await fotografar(
    page,
    testInfo,
    falhas,
    "52-entrar",
    "Gente de confiança, perto de casa.",
    async () => {
      await page.goto("/app/entrar")
    },
  )
  await fotografar(
    page,
    testInfo,
    falhas,
    "53-entrar-conta-rota",
    "Gente de confiança, perto de casa.",
    async () => {
      await page.goto("/app/entrar/conta")
    },
  )
  await fotografar(page, testInfo, falhas, "54-entrar-email", "Bom ver você de novo", async () => {
    await page.goto("/app/entrar")
    await page.getByRole("button", { name: "Já tenho conta", exact: true }).click()
  })
  await fotografar(page, testInfo, falhas, "55-entrar-codigo", "Digite o código", async () => {
    await page.goto("/app/entrar")
    await page.getByRole("button", { name: "Já tenho conta", exact: true }).click()
    await page.getByLabel("E-mail").fill(enderecoSintetico("fotos-entrada"))
    await page.getByRole("button", { name: "Mandar código", exact: true }).click()
  })
  await fotografar(
    page,
    testInfo,
    falhas,
    "56-entrar-ajuda-folha",
    "Falar com a gente",
    async () => {
      await page.goto("/app/entrar")
      await page.getByRole("button", { name: "Preciso de ajuda", exact: true }).click()
      await expect(page.locator("[data-folha]")).toBeVisible()
    },
  )

  // As perguntas de antes da conta (F01 R10), na ordem em que a pessoa responde.
  const passos = [
    ["52a-entrar-onde", "Em que cidade você mora?", "Começar"],
    ["52b-entrar-precisa", "Do que você precisa hoje?", "Manaus"],
    ["52c-entrar-mora", "Em que bairro você mora?", "Conserto em casa"],
    ["52d-entrar-resposta", "Isso aparece com a sua conta", "São Lázaro"],
    ["52e-entrar-participar", "Crie sua conta", "Criar conta"],
    ["52f-entrar-conta", "Crie sua conta ou entre", "CPF"],
  ] as const
  await page.goto("/app/entrar")
  for (const [arquivo, titulo, botao] of passos) {
    await fotografar(page, testInfo, falhas, arquivo, titulo, async () => {
      await page.getByRole("button", { name: botao, exact: true }).click()
    })
  }

  afirmarFotos(falhas)
})

test("entrada: passos de /entrar/$estado alcançáveis com conta nova", async ({
  page,
  baseURL,
}, testInfo) => {
  test.setTimeout(300_000)
  const falhas: Falha[] = []
  const origem = (baseURL ?? "http://127.0.0.1:3000").replace(/\/+$/, "")
  const cabecalhos = { origin: origem, "x-bivaque-app": "bivaque-spa" }

  const conta = await criarContaVerificada(enderecoSintetico("fotos-entrada"))
  await signInAsWithPassword(page.context(), conta.email, conta.senha)

  await fotografar(page, testInfo, falhas, "57-entrar-aceite", "Antes de continuar", async () => {
    await page.goto("/app/entrar/conta")
  })

  const aceite = await page.request.post(`${origem}/api/app/entry/consent`, {
    headers: cabecalhos,
  })
  expect(aceite.status(), "aceite dos documentos da entrada").toBe(200)

  await fotografar(
    page,
    testInfo,
    falhas,
    "58-entrar-cidade",
    "Em que cidade você mora?",
    async () => {
      await page.goto("/app/entrar/cidade")
    },
  )

  await fotografar(
    page,
    testInfo,
    falhas,
    "69-entrar-confirmado",
    "Vínculo confirmado",
    async () => {
      await page.goto("/app/entrar/cidade")
      await expect(page.getByRole("heading", { name: "Em que cidade você mora?" })).toBeVisible()
      await page.getByRole("button", { name: "Voltar", exact: true }).click()
    },
  )

  const rascunhoCidade = await page.request.put(`${origem}/api/app/entry/progress`, {
    headers: cabecalhos,
    data: { versao: 3, etapa: "cidade", estado: { cidade: "Manaus", cidadeIbge: "1302603" } },
  })
  expect(rascunhoCidade.status(), "rascunho da cidade").toBe(200)

  await fotografar(
    page,
    testInfo,
    falhas,
    "60-entrar-momento",
    "Em que bairro você mora?",
    async () => {
      await page.goto("/app/entrar/momento")
    },
  )

  const rascunhoMomento = await page.request.put(`${origem}/api/app/entry/progress`, {
    headers: cabecalhos,
    data: {
      versao: 3,
      etapa: "cidade",
      estado: { cidade: "Manaus", cidadeIbge: "1302603", momento: "morando" },
    },
  })
  expect(rascunhoMomento.status(), "rascunho do momento").toBe(200)

  const nome = "Pessoa Sintética"
  await fotografar(page, testInfo, falhas, "59-entrar-nome", "Boas-vindas ao Bivaque", async () => {
    await page.goto("/app/entrar/nome")
    await expect(page.getByLabel("Nome ou apelido")).toBeVisible()
  })

  const provisionamento = await page.request.post(`${origem}/api/app/entry/provision`, {
    headers: cabecalhos,
    data: { ibge_code: "1302603", display_name: nome, moment: "resident" },
  })
  expect(provisionamento.status(), "provisionamento da entrada").toBe(200)

  await fotografar(
    page,
    testInfo,
    falhas,
    "61-entrar-boas-vindas",
    "Boas-vindas ao Bivaque",
    async () => {
      await page.goto("/app/entrar/pronto")
    },
  )

  // Fecha a entrada como o botão "Entrar no Bivaque" faz, para não deixar rascunho.
  const encerramento = await page.request.delete(`${origem}/api/app/entry/notices`, {
    headers: cabecalhos,
  })
  expect(encerramento.status(), "encerramento da entrada").toBe(200)

  afirmarFotos(falhas)
})

test("entrada: conta não verificada percorre vínculo, CPF e Chave Familiar", async ({
  page,
  baseURL,
}, testInfo) => {
  test.setTimeout(360_000)
  const falhas: Falha[] = []
  const origem = (baseURL ?? "http://127.0.0.1:3000").replace(/\/+$/, "")
  const cabecalhos = { origin: origem, "x-bivaque-app": "bivaque-spa" }

  // Sem criarContaVerificada: o vínculo ainda não foi confirmado.
  const conta = await criarContaConfirmada(enderecoSintetico("fotos-entrada-vinculo"))
  await signInAsWithPassword(page.context(), conta.email, conta.senha)
  const aceite = await page.request.post(`${origem}/api/app/entry/consent`, {
    headers: cabecalhos,
  })
  expect(aceite.status(), "aceite dos documentos da entrada").toBe(200)

  try {
    await fotografar(
      page,
      testInfo,
      falhas,
      "70-entrar-vinculo",
      "Como você participa?",
      async () => {
        await page.goto("/app/entrar/vinculo")
      },
    )

    await fotografar(page, testInfo, falhas, "71-entrar-cpf", "Qual é seu CPF?", async () => {
      await page.getByRole("button", { name: "Sou militar", exact: true }).click()
    })

    await fotografar(
      page,
      testInfo,
      falhas,
      "72-entrar-cpf-invalido",
      "Qual é seu CPF?",
      async () => {
        // CPF inválido usado no teste de jornada (apps/app/tests/entrada-jornada.test.ts).
        await page.getByLabel("CPF").fill("000.000.000-00")
        await page.getByRole("button", { name: "Confirmar CPF", exact: true }).click()
        await expect(page.getByText("CPF inválido. Confira os dígitos.")).toBeVisible()
      },
    )

    await fotografar(
      page,
      testInfo,
      falhas,
      "73-entrar-chave",
      "Digite sua Chave Familiar",
      async () => {
        await page.getByRole("button", { name: "Voltar", exact: true }).click()
        await expect(page.getByRole("heading", { name: "Como você participa?" })).toBeVisible()
        await page.getByRole("button", { name: "Sou da família", exact: true }).click()
      },
    )

    await fotografar(
      page,
      testInfo,
      falhas,
      "74-entrar-chave-formato",
      "Digite sua Chave Familiar",
      async () => {
        await page.getByLabel("Chave Familiar").fill("ABCDEFG0")
        await page.getByRole("button", { name: "Continuar", exact: true }).click()
        await expect(page.getByText("Confira os oito caracteres da chave.")).toBeVisible()
      },
    )

    await fotografar(
      page,
      testInfo,
      falhas,
      "75-entrar-chave-pedir",
      "Peça o convite ao militar da família",
      async () => {
        await page.getByRole("button", { name: "Não tenho a chave", exact: true }).click()
      },
    )

    await fotografar(
      page,
      testInfo,
      falhas,
      "76-entrar-chave-nome",
      "Boas-vindas ao Bivaque",
      async () => {
        await page.getByRole("button", { name: "Já tenho a chave", exact: true }).click()
        await expect(page.getByRole("heading", { name: "Digite sua Chave Familiar" })).toBeVisible()
        await page.getByLabel("Chave Familiar").fill("ABCD2345")
        await page.getByRole("button", { name: "Continuar", exact: true }).click()
      },
    )
  } finally {
    await page.request.delete(`${origem}/api/app/entry/notices`, { headers: cabecalhos })
  }

  afirmarFotos(falhas)
})

test("entrada: CPF recusado, Portal fora, documento e análise (simulados)", async ({
  page,
  baseURL,
}, testInfo) => {
  test.setTimeout(300_000)
  const falhas: Falha[] = []
  const origem = (baseURL ?? "http://127.0.0.1:3000").replace(/\/+$/, "")
  const cabecalhos = { origin: origem, "x-bivaque-app": "bivaque-spa" }

  const conta = await criarContaConfirmada(enderecoSintetico("fotos-entrada-sim"))
  await signInAsWithPassword(page.context(), conta.email, conta.senha)
  const aceite = await page.request.post(`${origem}/api/app/entry/consent`, {
    headers: cabecalhos,
  })
  expect(aceite.status(), "aceite dos documentos da entrada").toBe(200)
  const rascunho = await page.request.put(`${origem}/api/app/entry/progress`, {
    headers: cabecalhos,
    data: { versao: 3, etapa: "vinculo", estado: {} },
  })
  expect(rascunho.status(), "rascunho do vínculo").toBe(200)

  // O Portal da Transparência é externo e não responde no CI; a resposta segue
  // o contrato de POST /api/app/entry/cpf (200 com outcome sem motivo técnico).
  let cpfSimulado: "rejected" | "temporary_error" = "rejected"
  await page.route("**/api/app/entry/cpf", async (rota) => {
    if (rota.request().method() !== "POST") {
      await rota.continue()
      return
    }
    await rota.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ outcome: { status: cpfSimulado } }),
    })
  })

  // A situação do documento vem de GET /api/app/entry/verification.
  let verificacaoSimulada: Readonly<Record<string, unknown>> = {
    autenticado: true,
    nivel: 0,
    status: null,
    membroDaCidade: false,
    documento: "none",
  }
  await page.route("**/api/app/entry/verification", async (rota) => {
    if (rota.request().method() !== "GET") {
      await rota.continue()
      return
    }
    await rota.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(verificacaoSimulada),
    })
  })

  await fotografar(
    page,
    testInfo,
    falhas,
    "77-entrar-cpf-recusado-simulada",
    "Qual é seu CPF?",
    async () => {
      cpfSimulado = "rejected"
      await page.goto("/app/entrar/cpf")
      await page.getByLabel("CPF").fill(CPF_SINTETICO)
      await page.getByRole("button", { name: "Confirmar CPF", exact: true }).click()
      await expect(
        page.getByText(
          "Não encontramos seu vínculo pelo CPF. Você pode enviar um documento para conferirmos.",
        ),
      ).toBeVisible()
      await expect(
        page.getByRole("button", { name: "Enviar documento", exact: true }),
      ).toBeVisible()
    },
  )

  await fotografar(
    page,
    testInfo,
    falhas,
    "78-entrar-documento-simulada",
    "Envie seu documento",
    async () => {
      await page.getByRole("button", { name: "Enviar documento", exact: true }).click()
    },
  )

  await fotografar(
    page,
    testInfo,
    falhas,
    "79-entrar-cpf-portal-fora-simulada",
    "Qual é seu CPF?",
    async () => {
      cpfSimulado = "temporary_error"
      await page.goto("/app/entrar/cpf")
      await expect(page.getByRole("heading", { name: "Qual é seu CPF?" })).toBeVisible()
      await page.getByLabel("CPF").fill(CPF_SINTETICO)
      await page.getByRole("button", { name: "Confirmar CPF", exact: true }).click()
      await expect(
        page.getByText(
          "Não conseguimos confirmar seu vínculo pelo Portal agora. Tente de novo ou envie um documento.",
        ),
      ).toBeVisible()
    },
  )

  // Enviado para análise: documento em análise no servidor (in_review).
  await fotografar(
    page,
    testInfo,
    falhas,
    "80-entrar-analise-simulada",
    "Documento em análise",
    async () => {
      verificacaoSimulada = { ...verificacaoSimulada, documento: "in_review" }
      await page.goto("/app/entrar/analise")
    },
  )

  // Situação indisponível: a verificação não devolve a situação do documento.
  await fotografar(
    page,
    testInfo,
    falhas,
    "81-entrar-analise-indisponivel-simulada",
    "Situação do vínculo",
    async () => {
      verificacaoSimulada = { autenticado: true, nivel: 0, status: null, membroDaCidade: false }
      await page.goto("/app/entrar/analise")
    },
  )

  await page.request.delete(`${origem}/api/app/entry/notices`, { headers: cabecalhos })
  afirmarFotos(falhas)
})

test("entrada: erro do Google, sessão com erro, permissão e sem conexão (simulados)", async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000)
  const falhas: Falha[] = []

  await fotografar(
    page,
    testInfo,
    falhas,
    "82-entrar-google-erro",
    "Crie sua conta ou entre",
    async () => {
      await page.goto("/app/entrar?erro=provedor")
      await expect(
        page.getByText("Não foi possível entrar com o Google. Tente de novo."),
      ).toBeVisible()
    },
  )

  // Falha do servidor na leitura da sessão: 503, 403 e rede caída.
  let modo: "erro" | "permissao" | "sem-conexao" = "erro"
  await page.route("**/api/app/entry/progress", async (rota) => {
    if (rota.request().method() !== "GET") {
      await rota.continue()
      return
    }
    if (modo === "erro") {
      await rota.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ autenticado: true, erro: "leitura-indisponivel" }),
      })
      return
    }
    if (modo === "permissao") {
      await rota.fulfill({
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({ erro: "recusado" }),
      })
      return
    }
    await rota.abort("failed")
  })

  await fotografar(
    page,
    testInfo,
    falhas,
    "83-entrar-erro-simulada",
    "Vamos tentar de novo?",
    async () => {
      modo = "erro"
      await page.goto("/app/entrar")
      await expect(page.getByText("Não carregou", { exact: true })).toBeVisible()
    },
  )

  await fotografar(
    page,
    testInfo,
    falhas,
    "84-entrar-permissao-simulada",
    "Acesso à entrada",
    async () => {
      modo = "permissao"
      await page.goto("/app/entrar")
      await expect(
        page.getByText("Não foi possível acessar esta etapa", { exact: true }),
      ).toBeVisible()
    },
  )

  await fotografar(
    page,
    testInfo,
    falhas,
    "85-entrar-sem-conexao-simulada",
    "Sem conexão",
    async () => {
      modo = "sem-conexao"
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false })
      })
      await page.goto("/app/entrar")
    },
  )

  afirmarFotos(falhas)
})

test("membro: não encontrado, sem conexão, erro e sem permissão (simulados)", async ({
  page,
  context,
  baseURL,
}, testInfo) => {
  test.setTimeout(300_000)
  const falhas: Falha[] = []
  await criarPersona(page, baseURL, { prefixo: "fotos-erro" })

  await fotografar(
    page,
    testInfo,
    falhas,
    "86-nao-encontrado",
    "Página não encontrada",
    async () => {
      await page.goto("/app/endereco-que-nao-existe")
    },
  )

  try {
    await fotografar(page, testInfo, falhas, "87-sem-conexao-aviso", null, async () => {
      await page.goto("/app/inicio")
      await expect(page.getByRole("heading", { name: "Manaus", level: 1 })).toBeVisible()
      await context.setOffline(true)
      await expect(
        page.getByRole("status").filter({ hasText: "Sem conexão" }).first(),
      ).toBeVisible()
    })
  } finally {
    await context.setOffline(false)
  }

  let conversasModo: "sem-conexao" | "erro" | "sem-permissao" = "sem-conexao"
  await page.route("**/api/app/conversas*", async (rota) => {
    if (conversasModo === "sem-conexao") {
      await rota.abort("failed")
      return
    }
    if (conversasModo === "erro") {
      await rota.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ erro: "indisponivel" }),
      })
      return
    }
    await rota.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ erro: "recusado" }),
    })
  })

  await fotografar(page, testInfo, falhas, "88-sem-conexao-simulada", "Sem conexão", async () => {
    conversasModo = "sem-conexao"
    await page.goto("/app/conversas")
    await expect(
      page.getByText("Confira a internet e tente de novo.", { exact: true }),
    ).toBeVisible()
  })

  await fotografar(page, testInfo, falhas, "89-erro-simulada", "Não carregou", async () => {
    conversasModo = "erro"
    await page.goto("/app/conversas")
    await expect(
      page.getByText("O serviço está indisponível agora. Tente de novo em instantes.", {
        exact: true,
      }),
    ).toBeVisible()
  })

  await fotografar(
    page,
    testInfo,
    falhas,
    "90-sem-permissao-simulada",
    "Não foi possível abrir suas conversas",
    async () => {
      conversasModo = "sem-permissao"
      await page.goto("/app/conversas")
      await expect(
        page.getByText("Sua conta não pode fazer isso agora.", {
          exact: true,
        }),
      ).toBeVisible()
    },
  )

  afirmarFotos(falhas)
})

test("membro nível 1: criar página de negócio recebe 403 de nível dois", async ({
  page,
  baseURL,
}, testInfo) => {
  test.setTimeout(240_000)
  const falhas: Falha[] = []

  const conta = await criarContaVerificada(enderecoSintetico("fotos-nivel-um"))
  await signInAsWithPassword(page.context(), conta.email, conta.senha)
  await provisionarMembroDescartavel(page, baseURL, { nome: "Pessoa Sintética" })

  await fotografar(
    page,
    testInfo,
    falhas,
    "91-nivel-dois-necessario",
    "Crie sua página de negócio",
    async () => {
      await page.goto("/app/meu-negocio?novo=1")
      await expect(page.getByRole("heading", { name: "Crie sua página de negócio" })).toBeVisible()
      await page.getByLabel("Nome do negócio").fill("Oficina Sintética")
      await page.getByLabel("Categoria").selectOption("assistencia_tecnica")
      await page.getByRole("button", { name: "Criar minha página" }).click()
      await expect(
        page.getByText(
          "Esta ação pede a verificação de documento. Confirme seu e-mail funcional ou envie um documento.",
        ),
      ).toBeVisible()
    },
  )

  afirmarFotos(falhas)
})
