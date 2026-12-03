import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { expect, type Page, test } from "@playwright/test"
import { simularCriar } from "./criar-ajuda"

/**
 * V1-004 — indicar um profissional com o consentimento dele. HTTP controlado: prova a interface
 * e o contrato de rede (o que a tela manda, o que mostra e, principalmente, o que NÃO faz).
 * A privacidade e a persistência são do pgTAP `supabase/tests/v1-004-indicacao-profissional.sql`.
 *
 * O servidor falso abaixo guarda o estado: abrir o link (GET) nunca o muda, só o POST decide.
 */
const TOKEN = "ab".repeat(32)
const FICHA = "30000000-0000-4000-8000-0000000000b1"
const INDICADA = "30000000-0000-4000-8000-0000000000b2"
const CAPTURAS = join(process.cwd(), "..", "..", ".visual", "v1-004")
const LARGURAS_DA_EVIDENCIA = new Set(["mobile-375", "tablet-768", "desktop-1440"])

const CATEGORIAS = [
  { id: "alimentacao", nome: "Alimentação" },
  { id: "reparos", nome: "Reparos" },
]

async function capturar(page: Page, nome: string, testInfo: { project: { name: string } }) {
  if (!LARGURAS_DA_EVIDENCIA.has(testInfo.project.name)) return
  mkdirSync(CAPTURAS, { recursive: true })
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.screenshot({
    path: join(CAPTURAS, `${testInfo.project.name}-${nome}.png`),
    animations: "disabled",
  })
}

/** O lançamento é só claro: o escuro é imposto por observador, como nos outros specs. */
async function forcarTema(page: Page, tema: "light" | "dark") {
  await page.emulateMedia({ colorScheme: tema })
  if (tema === "light") return
  await page.addInitScript(() => {
    const iniciar = () => {
      const aplicar = () => {
        if (document.documentElement.dataset["tema"] !== "escuro")
          document.documentElement.dataset["tema"] = "escuro"
      }
      new MutationObserver(aplicar).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-tema"],
      })
      aplicar()
    }
    if (document.documentElement) iniciar()
    else {
      new MutationObserver((_, observador) => {
        if (!document.documentElement) return
        observador.disconnect()
        iniciar()
      }).observe(document, { childList: true })
    }
  })
}

type Servidor = {
  pendentes: { id: string; categoria: string; categoriaNome: string; estado: string }[]
  criadas: unknown[]
  retiradas: string[]
  leiturasDoLink: number
  decisoes: unknown[]
  estadoDoLink: "pendente" | "aceita" | "recusada"
  pedidos: unknown[]
}

function novoServidor(): Servidor {
  return {
    pendentes: [],
    criadas: [],
    retiradas: [],
    leiturasDoLink: 0,
    decisoes: [],
    estadoDoLink: "pendente",
    pedidos: [],
  }
}

async function simularIndicacoes(page: Page, servidor: Servidor) {
  await page.route(/\/api\/app\/indicacoes-profissionais(?:\?|$)/, async (rota) => {
    if (rota.request().method() === "GET")
      return rota.fulfill({ json: { pendentes: servidor.pendentes, categorias: CATEGORIAS } })
    const corpo = rota.request().postDataJSON() as Record<string, unknown>
    servidor.criadas.push(corpo)
    const id = `70000000-0000-4000-8000-00000000000${servidor.criadas.length}`
    servidor.pendentes.push({
      id,
      categoria: String(corpo["categoria"]),
      categoriaNome: "Alimentação",
      estado: "aguardando-confirmacao",
    })
    return rota.fulfill({
      status: 201,
      json: {
        indicacao: {
          id,
          caminho: `/app/entrar?indicacao=${TOKEN}`,
          estado: "aguardando-confirmacao",
        },
      },
    })
  })
  await page.route(/\/api\/app\/indicacoes-profissionais\/minhas\/[^/?]+$/, async (rota) => {
    const id = rota.request().url().split("/").pop() ?? ""
    servidor.retiradas.push(id)
    servidor.pendentes = servidor.pendentes.filter((item) => item.id !== id)
    return rota.fulfill({ json: { retirada: id } })
  })
}

async function simularLink(page: Page, servidor: Servidor) {
  await page.route(new RegExp(`/api/app/indicacoes-profissionais/${TOKEN}$`), async (rota) => {
    if (servidor.estadoDoLink !== "pendente")
      return rota.fulfill({ status: 404, json: { erro: "indicacao-nao-encontrada" } })
    if (rota.request().method() === "GET") {
      servidor.leiturasDoLink += 1
      return rota.fulfill({
        json: {
          indicacao: {
            nome: "Marmitas da Ju",
            categoria: "alimentacao",
            categoriaNome: "Alimentação",
            cidade: "Manaus",
          },
        },
      })
    }
    const corpo = rota.request().postDataJSON() as { decisao: string }
    servidor.decisoes.push(corpo)
    servidor.estadoDoLink = corpo.decisao === "aceitar" ? "aceita" : "recusada"
    return rota.fulfill({ json: { decisao: corpo.decisao === "aceitar" ? "aceita" : "recusada" } })
  })
}

for (const tema of ["light", "dark"] as const) {
  test.describe(`V1-004 — indicar profissional em ${tema}`, () => {
    test.beforeEach(async ({ page }) => forcarTema(page, tema))

    test("Indicar: cria o link uma vez e a lista só diz aguardando confirmação", async ({
      page,
    }, testInfo) => {
      await simularCriar(page)
      const servidor = novoServidor()
      await simularIndicacoes(page, servidor)
      await page.goto("/app/inicio")
      await page.locator('[data-acao="criar"]').click()
      await page.locator('[data-escolha="indicate"]').click()
      const fluxo = page.locator('[data-fluxo="indicar-profissional"]')
      await expect(fluxo).toBeVisible()
      await expect(page.locator('[data-lista="indicacoes-pendentes"]')).toContainText(
        "Nenhuma indicação esperando resposta",
      )
      await capturar(page, `${tema}-01-indicar-vazio`, testInfo)

      // Campos vazios: a tela explica campo a campo e não manda nada.
      await page.getByRole("button", { name: "Criar link de confirmação" }).click()
      await expect(fluxo).toContainText("Escreva o nome do profissional")
      await expect(fluxo).toContainText("Escreva o telefone com DDD")
      await expect(fluxo).toContainText("Escolha a área em que ele atua")
      expect(servidor.criadas).toHaveLength(0)

      await page.getByLabel("Nome do profissional ou do negócio").fill("Marmitas da Ju")
      await page.getByLabel("Telefone com DDD").fill("(92) 99999-0000")
      await page.getByLabel("Área de atuação").selectOption("alimentacao")
      await capturar(page, `${tema}-02-indicar-preenchido`, testInfo)
      await page.getByRole("button", { name: "Criar link de confirmação" }).click()

      const etapa = page.locator('[data-etapa="link"]')
      await expect(etapa).toBeVisible()
      await expect(page.locator('[data-campo="link-da-indicacao"]')).toHaveValue(
        new RegExp(`/app/entrar\\?indicacao=${TOKEN}$`),
      )
      expect(servidor.criadas).toEqual([
        { nome: "Marmitas da Ju", telefone: "(92) 99999-0000", categoria: "alimentacao" },
      ])
      // A lista de pendências mostra só o estado e a área: nunca o nome nem o telefone.
      const lista = page.locator('[data-lista="indicacoes-pendentes"]')
      await expect(lista).toContainText("Aguardando confirmação")
      await expect(lista).toContainText("Alimentação")
      await expect(lista).not.toContainText("Marmitas da Ju")
      await expect(lista).not.toContainText("99999")
      await capturar(page, `${tema}-03-indicar-link`, testInfo)

      // "Indicar outro": o link some e o formulário volta vazio.
      await page.getByRole("button", { name: "Indicar outro" }).click()
      await expect(page.locator('[data-campo="link-da-indicacao"]')).toHaveCount(0)
      await expect(page.getByLabel("Nome do profissional ou do negócio")).toHaveValue("")

      // Retirar apaga a indicação pendente.
      await page.getByRole("button", { name: "Retirar" }).click()
      await expect(lista).toContainText("Nenhuma indicação esperando resposta")
      expect(servidor.retiradas).toHaveLength(1)
    })

    test("Indicar: o limite do servidor aparece com a frase dele e o texto fica no campo", async ({
      page,
    }) => {
      await simularCriar(page)
      await page.route(/\/api\/app\/indicacoes-profissionais(?:\?|$)/, async (rota) => {
        if (rota.request().method() === "GET")
          return rota.fulfill({ json: { pendentes: [], categorias: CATEGORIAS } })
        return rota.fulfill({
          status: 429,
          json: { erro: "limite", mensagem: "Você já tem cinco indicações esperando resposta." },
        })
      })
      await page.goto("/app/inicio")
      await page.locator('[data-acao="criar"]').click()
      await page.locator('[data-escolha="indicate"]').click()
      await page.getByLabel("Nome do profissional ou do negócio").fill("Marmitas da Ju")
      await page.getByLabel("Telefone com DDD").fill("92999990000")
      await page.getByLabel("Área de atuação").selectOption("alimentacao")
      await page.getByRole("button", { name: "Criar link de confirmação" }).click()
      await expect(page.getByRole("alert")).toContainText("cinco indicações")
      await expect(page.getByLabel("Nome do profissional ou do negócio")).toHaveValue(
        "Marmitas da Ju",
      )
    })

    test("Link: abrir três vezes só lê; aceitar é o POST que decide", async ({
      page,
    }, testInfo) => {
      const servidor = novoServidor()
      await simularLink(page, servidor)
      for (let vez = 0; vez < 3; vez++) {
        await page.goto(`/app/entrar?indicacao=${TOKEN}`)
        await expect(page.locator('[data-campo="nome-indicado"]')).toHaveText("Marmitas da Ju")
      }
      // Três aberturas, nenhuma decisão e o estado do link intacto.
      expect(servidor.leiturasDoLink).toBeGreaterThanOrEqual(3)
      expect(servidor.decisoes).toHaveLength(0)
      expect(servidor.estadoDoLink).toBe("pendente")
      await expect(page.locator('[data-tela="confirmar-indicacao"]')).toContainText(
        "Abrir este link não decide nada",
      )
      await expect(page.locator('[data-tela="confirmar-indicacao"]')).not.toContainText("99999")
      await capturar(page, `${tema}-04-link-previa`, testInfo)

      await page.locator('[data-acao="aceitar-indicacao"]').click()
      await expect(page.locator('[data-resultado="aceita"]')).toContainText("aparece para a cidade")
      expect(servidor.decisoes).toEqual([{ decisao: "aceitar" }])
      await capturar(page, `${tema}-05-link-aceito`, testInfo)

      // Depois de decidido, o mesmo link responde como inexistente.
      await page.goto(`/app/entrar?indicacao=${TOKEN}`)
      await expect(page.locator('[data-estado="sem-link"]')).toBeVisible()
    })

    test("Link: recusar apaga e o link deixa de existir", async ({ page }, testInfo) => {
      const servidor = novoServidor()
      await simularLink(page, servidor)
      await page.goto(`/app/entrar?indicacao=${TOKEN}`)
      await page.locator('[data-acao="recusar-indicacao"]').click()
      await expect(page.locator('[data-resultado="recusada"]')).toContainText(
        "Você não aparece para ninguém",
      )
      expect(servidor.decisoes).toEqual([{ decisao: "recusar" }])
      await capturar(page, `${tema}-06-link-recusado`, testInfo)
      await page.goto(`/app/entrar?indicacao=${TOKEN}`)
      await expect(page.locator('[data-estado="sem-link"]')).toContainText("não vale mais")
    })

    test("Link: vencido ou desconhecido cai na mesma frase, sem pista do motivo", async ({
      page,
    }, testInfo) => {
      await page.route(/\/api\/app\/indicacoes-profissionais\/[0-9a-f]{64}$/, (rota) =>
        rota.fulfill({ status: 404, json: { erro: "indicacao-nao-encontrada" } }),
      )
      await page.goto(`/app/entrar?indicacao=${"cd".repeat(32)}`)
      await expect(page.locator('[data-estado="sem-link"]')).toContainText(
        "Este link não vale mais",
      )
      await capturar(page, `${tema}-07-link-vencido`, testInfo)
    })

    test("Link: erro do servidor oferece tentar de novo e não decide nada", async ({ page }) => {
      let chamadas = 0
      await page.route(/\/api\/app\/indicacoes-profissionais\/[0-9a-f]{64}$/, (rota) => {
        chamadas += 1
        if (chamadas === 1) return rota.fulfill({ status: 503, json: { erro: "indisponivel" } })
        return rota.fulfill({
          json: {
            indicacao: {
              nome: "Marmitas da Ju",
              categoria: "alimentacao",
              categoriaNome: "Alimentação",
              cidade: "Manaus",
            },
          },
        })
      })
      await page.goto(`/app/entrar?indicacao=${TOKEN}`)
      await page.getByRole("button", { name: /Tentar de novo/ }).click()
      await expect(page.locator('[data-campo="nome-indicado"]')).toHaveText("Marmitas da Ju")
    })

    test("Link: indicar a si mesmo é recusado com a frase do servidor", async ({ page }) => {
      await page.route(/\/api\/app\/indicacoes-profissionais\/[0-9a-f]{64}$/, (rota) => {
        if (rota.request().method() === "GET")
          return rota.fulfill({
            json: {
              indicacao: {
                nome: "Marmitas da Ju",
                categoria: "alimentacao",
                categoriaNome: "Alimentação",
                cidade: "Manaus",
              },
            },
          })
        return rota.fulfill({
          status: 403,
          json: {
            erro: "propria-indicacao",
            mensagem: "Quem indicou não pode aceitar a própria indicação.",
          },
        })
      })
      await page.goto(`/app/entrar?indicacao=${TOKEN}`)
      await page.locator('[data-acao="aceitar-indicacao"]').click()
      await expect(page.getByRole("alert")).toContainText("não pode aceitar a própria indicação")
    })

    test("Ficha: pública indicada mostra o telefone, sem pedido nem notas, e todo negócio oferece assumir ou remover", async ({
      page,
    }, testInfo) => {
      const servidor = novoServidor()
      const base = {
        categoria: "alimentacao",
        categoriaNome: "Alimentação",
        cidade: "Manaus",
        descricao: null,
        foto: null,
        fotoDescricao: null,
        servicos: [],
        horario: null,
        bairros: [],
      }
      await page.route(new RegExp(`/api/app/negocios/${INDICADA}(?:\\?|$)`), (rota) =>
        rota.fulfill({
          json: {
            negocio: {
              ...base,
              id: INDICADA,
              nome: "Marmitas da Ju",
              indicado: true,
              telefone: "+5592999990000",
              podePedir: false,
            },
          },
        }),
      )
      await page.route(new RegExp(`/api/app/negocios/${FICHA}(?:\\?|$)`), (rota) =>
        rota.fulfill({
          json: {
            negocio: {
              ...base,
              id: FICHA,
              nome: "Oficina do Zé",
              descricao: "Conserto geral.",
              indicado: false,
              telefone: null,
              podePedir: true,
            },
          },
        }),
      )
      await page.route(/\/api\/app\/negocios\/[^/]+\/notas(?:\?|$)/, (rota) =>
        rota.fulfill({ json: { notas: [], proximo: null } }),
      )
      const respostas: number[] = []
      await page.route(/\/api\/app\/negocios\/[^/]+\/assumir$/, (rota) => {
        servidor.pedidos.push(rota.request().postDataJSON())
        respostas.push(202)
        return rota.fulfill({
          status: 202,
          json: { recebido: true, mensagem: "Recebemos o seu pedido." },
        })
      })

      await page.goto(`/app/negocio/${INDICADA}`)
      await expect(page.getByRole("heading", { level: 1, name: "Marmitas da Ju" })).toBeVisible()
      await expect(page.locator('[data-campo="telefone-indicado"]')).toHaveText("+5592999990000")
      await expect(page.locator('[data-acao="pedir-orcamento"]')).toHaveCount(0)
      await expect(page.getByLabel("Deixe uma nota para a vizinhança")).toHaveCount(0)
      await capturar(page, `${tema}-08-ficha-indicada`, testInfo)

      await page.locator('[data-acao="assumir-ou-remover"]').click()
      const dialogo = page.locator('[data-sobreposicao="dialogo"]')
      await expect(dialogo).toBeVisible()
      await capturar(page, `${tema}-09-assumir-ou-remover`, testInfo)
      await dialogo.getByLabel("Contato para retorno (opcional)").fill("ju@example.invalid")
      await dialogo.getByText("Remover a ficha", { exact: true }).click()
      await dialogo.getByRole("button", { name: "Enviar pedido" }).click()
      await expect(dialogo.locator('[data-etapa="pedido-enviado"]')).toContainText(
        "Recebemos o seu pedido",
      )
      expect(servidor.pedidos).toEqual([{ tipo: "remover", contato: "ju@example.invalid" }])
      await capturar(page, `${tema}-10-pedido-enviado`, testInfo)

      // Um negócio com dono mostra o mesmo botão e recebe a mesma resposta neutra.
      await page.goto(`/app/negocio/${FICHA}`)
      await expect(page.locator('[data-acao="pedir-orcamento"]')).toBeVisible()
      await page.locator('[data-acao="assumir-ou-remover"]').click()
      await page
        .locator('[data-sobreposicao="dialogo"]')
        .getByRole("button", { name: "Enviar pedido" })
        .click()
      await expect(page.locator('[data-etapa="pedido-enviado"]')).toContainText(
        "Recebemos o seu pedido",
      )
      expect(respostas).toEqual([202, 202])
    })
  })
}
