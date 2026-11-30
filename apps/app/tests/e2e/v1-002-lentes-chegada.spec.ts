import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { expect, type Page, test } from "@playwright/test"

import { larguraDaProva } from "./inicio-busca-ajuda"

/**
 * V1-002 — lentes Cidade e Bairro, cartão de chegada e Pedidos abertos no Início.
 *
 * A rota `/api/app/inicio` é simulada com a mesma regra do servidor: a lente
 * efetiva é Bairro só com bairro no perfil, o filtro de Bairro vale para os
 * anúncios do próprio bairro, e a chegada só aparece quando recente. A persona
 * é de Porto Velho, para provar que o Início abre na cidade do perfil, e não em
 * Manaus. Os cartões de "Comece no Bivaque" também são simulados, para que a
 * tela não mostre o erro de uma leitura que o teste não cobre.
 *
 * Prova: 375, 768 e 1440, claro e escuro para o fluxo. O app de lançamento é só
 * claro (`tema.ts`), então as capturas são só no claro.
 */

type Anuncio = {
  id: string
  title: string
  kind: string
  price_cents: number
  neighborhood: string
}
type Pergunta = {
  id: string
  title: string
  reply_count: number
  is_resolved: boolean
  group_name: null
}

type Persona = {
  cidade: string
  bairro: string | null
  chegada: { data: string } | null
  anuncios: readonly Anuncio[]
  perguntas: readonly Pergunta[]
}

const ANUNCIOS: readonly Anuncio[] = [
  {
    id: "i-centro",
    title: "Berço com colchão",
    kind: "item",
    price_cents: 45000,
    neighborhood: "Centro",
  },
  {
    id: "i-flores",
    title: "Sofá retrátil",
    kind: "item",
    price_cents: 80000,
    neighborhood: "Flores",
  },
]

const PERGUNTAS: readonly Pergunta[] = [
  {
    id: "p-sem",
    title: "Pediatra perto do Centro?",
    reply_count: 0,
    is_resolved: false,
    group_name: null,
  },
  {
    id: "p-com",
    title: "Diarista confiável?",
    reply_count: 2,
    is_resolved: false,
    group_name: null,
  },
]

function diaRelativo(dias: number): string {
  const data = new Date()
  data.setUTCDate(data.getUTCDate() + dias)
  return data.toISOString().slice(0, 10)
}

const SEM_BAIRRO: Persona = {
  cidade: "Porto Velho",
  bairro: null,
  chegada: null,
  anuncios: ANUNCIOS,
  perguntas: PERGUNTAS,
}

const COM_BAIRRO_E_CHEGADA: Persona = {
  cidade: "Porto Velho",
  bairro: "Centro",
  chegada: { data: diaRelativo(-10) },
  anuncios: ANUNCIOS,
  perguntas: PERGUNTAS,
}

/** A rota simulada: a mesma regra de `apps/web/app/api/app/inicio/route.ts`. */
async function simularInicio(page: Page, persona: Persona): Promise<string[]> {
  const lentes: string[] = []
  await page.route(/\/api\/app\/inicio(?:\?|$)/, (rota) => {
    const endereco = new URL(rota.request().url())
    const pedida = endereco.searchParams.get("lente") ?? "cidade"
    lentes.push(pedida)
    if (pedida !== "cidade" && pedida !== "bairro") {
      return rota.fulfill({ status: 400, json: { erro: "parametro-invalido" } })
    }
    const lente = pedida === "bairro" && persona.bairro !== null ? "bairro" : "cidade"
    const anuncios =
      lente === "bairro"
        ? persona.anuncios.filter((anuncio) => anuncio.neighborhood === persona.bairro)
        : persona.anuncios
    return rota.fulfill({
      json: {
        cidade: persona.cidade,
        lente,
        bairro: persona.bairro,
        chegada: persona.chegada,
        perguntas: persona.perguntas,
        eventos: [],
        anuncios,
        negocios: [],
        grupos: [],
        proximo: null,
      },
    })
  })
  return lentes
}

/**
 * As leituras do cartão "Comece no Bivaque", com o formato mínimo que o app aceita
 * como contrato. Progresso zero: é o estado de quem acabou de entrar.
 */
async function simularComeceNoBivaque(page: Page): Promise<void> {
  const caminho = (url: URL) => url.pathname
  await page.route(
    (url) => caminho(url) === "/api/app/voce",
    (rota) =>
      rota.fulfill({
        json: {
          perfil: {
            nome: "Ana Souza",
            bio: null,
            cidade: { id: "cidade-pv", nome: "Porto Velho" },
            outbound: null,
            localizacao: { cep: null, definida: false },
            distanciaDisponivel: false,
          },
          contagens: { salvos: 0, anuncios: 0, perguntas: 0, grupos: 0 },
          conta: { exclusaoPendente: false },
        },
      }),
  )
  await page.route(
    (url) => caminho(url) === "/api/app/voce/familia",
    (rota) =>
      rota.fulfill({
        json: { familia: { podeConvidar: false, pendentes: [] }, vinculoAceito: false },
      }),
  )
  await page.route(
    (url) => caminho(url) === "/api/app/voce/avatar",
    (rota) => rota.fulfill({ json: { temFoto: false, url: null } }),
  )
  await page.route(
    (url) => caminho(url) === "/api/app/prestador/conta",
    (rota) =>
      rota.fulfill({
        json: {
          conta: { email: null, temFicha: false, telefone: null, telefonePublico: false },
        },
      }),
  )
  await page.route(
    (url) => caminho(url) === "/api/app/avisos/preferencias",
    (rota) =>
      rota.fulfill({
        json: {
          preferencias: {
            comments: false,
            events: false,
            productNews: false,
            indications: false,
            messages: false,
            resumoCidade: "off",
            channels: [],
          },
          configurado: false,
        },
      }),
  )
}

/**
 * A leitura do Guia da cidade do perfil, sem entradas: a seção "Chegando na cidade"
 * é desenhada pela estrutura do Guia, então basta a resposta vazia do contrato.
 */
async function simularGuia(page: Page): Promise<void> {
  await page.route(
    (url) => url.pathname === "/api/app/guia",
    (rota) => rota.fulfill({ json: { cidade: "Porto Velho", entradas: [], proximo: null } }),
  )
}

const DIRETORIO_DAS_CAPTURAS = join(process.cwd(), "..", "..", ".visual", "v1-002")

/**
 * Captura da viewport com a seção levada ao alcance, pelo título. O contêiner de
 * rolagem é o do app: a seção é rolada para dentro da viewport antes da captura,
 * e a imagem mostra o que a pessoa veria naquele ponto da tela.
 */
async function capturarSecao(page: Page, titulo: string, nome: string): Promise<void> {
  mkdirSync(DIRETORIO_DAS_CAPTURAS, { recursive: true })
  const secao = page.locator('[data-secao="sim"]').filter({
    has: page.getByRole("heading", { name: titulo, exact: true }),
  })
  await secao.first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(DIRETORIO_DAS_CAPTURAS, `${nome}.png`) })
}

test.beforeEach(({ page: _pagina }, testInfo) => {
  test.skip(larguraDaProva(testInfo.project.name) === null, "provado em 375, 768 e 1440")
})

for (const tema of ["light", "dark"] as const) {
  test.describe(`tema ${tema}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema })
    })

    test("abre na cidade do perfil, sem bairro: sem chip Bairro, sem cartão de chegada", async ({
      page,
    }, testInfo) => {
      const erros: string[] = []
      page.on("pageerror", (erro) => erros.push(erro.message))
      await simularComeceNoBivaque(page)
      const lentes = await simularInicio(page, SEM_BAIRRO)
      await page.goto("/app/inicio")

      await expect(page.getByRole("heading", { name: "Sua rede em Porto Velho" })).toBeVisible()
      await expect(page.locator('[data-chip="cidade"]')).toHaveCount(0)
      await expect(page.locator('[data-chip="bairro"]')).toHaveCount(0)
      await expect(page.getByText("Chegou agora em Porto Velho?")).toHaveCount(0)
      await expect(page.getByText("Berço com colchão", { exact: true })).toBeVisible()
      await expect(page.getByText("Sofá retrátil", { exact: true })).toBeVisible()
      expect(lentes.every((lente) => lente === "cidade")).toBe(true)

      const larguraDaTela = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(larguraDaTela).toBeLessThanOrEqual(testInfo.project.use.viewport?.width ?? 0)
      expect(erros).toEqual([])
      if (tema === "light") {
        await capturarSecao(
          page,
          "Oportunidades perto de você",
          `${testInfo.project.name}-claro-sem-bairro-anuncios`,
        )
      }
    })

    test("com bairro no perfil: Bairro filtra os anúncios e a nota diz o que segue da cidade", async ({
      page,
    }, testInfo) => {
      await simularComeceNoBivaque(page)
      const lentes = await simularInicio(page, COM_BAIRRO_E_CHEGADA)
      await page.goto("/app/inicio")

      const chipBairro = page.locator('[data-chip="bairro"]')
      await expect(chipBairro).toBeVisible()
      await expect(page.locator('[data-chip="cidade"]')).toHaveAttribute("data-estado", "on")
      await expect(page.getByText("Berço com colchão", { exact: true })).toBeVisible()
      await expect(page.getByText("Sofá retrátil", { exact: true })).toBeVisible()

      await chipBairro.click()
      await expect(chipBairro).toHaveAttribute("data-estado", "on")
      await expect(page.getByText("Sofá retrátil", { exact: true })).toHaveCount(0)
      await expect(page.getByText("Berço com colchão", { exact: true })).toBeVisible()
      // O escopo é dito na tela: Negócios, pedidos e eventos seguem da cidade inteira.
      await expect(
        page.getByText(/Negócios, pedidos e eventos seguem da cidade inteira/),
      ).toBeVisible()
      expect(lentes).toContain("bairro")

      const larguraDaTela = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(larguraDaTela).toBeLessThanOrEqual(testInfo.project.use.viewport?.width ?? 0)
      if (tema === "light") {
        await capturarSecao(
          page,
          "Oportunidades perto de você",
          `${testInfo.project.name}-claro-com-bairro-anuncios`,
        )
      }
    })

    test("chegada recente leva à seção 'Chegando na cidade' do guia da cidade do perfil", async ({
      page,
    }, testInfo) => {
      await simularComeceNoBivaque(page)
      await simularInicio(page, COM_BAIRRO_E_CHEGADA)
      await simularGuia(page)
      await page.goto("/app/inicio")

      await expect(page.getByText("Chegou agora em Porto Velho?")).toBeVisible()
      await page.getByRole("button", { name: "Abrir o guia de chegada" }).click()
      await expect(page).toHaveURL(/\/app\/guia$/)
      await expect(page.getByRole("heading", { name: "Chegando na cidade" })).toBeVisible()
      if (tema === "light") {
        await page.screenshot({
          path: join(DIRETORIO_DAS_CAPTURAS, `${testInfo.project.name}-claro-guia-chegada.png`),
        })
      }
    })

    test("Pedidos abertos lista só o que não tem resposta e abre o pedido", async ({
      page,
    }, testInfo) => {
      await simularComeceNoBivaque(page)
      await simularInicio(page, SEM_BAIRRO)
      await page.goto("/app/inicio")

      await expect(page.getByRole("heading", { name: "Pedidos abertos" })).toBeVisible()
      await expect(page.getByText("Pediatra perto do Centro?", { exact: true })).toBeVisible()
      await expect(page.getByText("Diarista confiável?", { exact: true })).toHaveCount(0)

      if (tema === "light") {
        await capturarSecao(
          page,
          "Pedidos abertos",
          `${testInfo.project.name}-claro-sem-bairro-pedidos`,
        )
      }
      // O pedido abre pelo botão de resposta do cartão: é o fluxo de pergunta existente.
      await page.getByRole("button", { name: "Responder", exact: true }).click()
      await expect(page).toHaveURL(/\/app\/pergunta\/p-sem$/)
    })

    test("voltar ao Início restaura a lente Bairro pela entrada do histórico", async ({ page }) => {
      await simularComeceNoBivaque(page)
      await simularInicio(page, COM_BAIRRO_E_CHEGADA)
      await page.goto("/app/inicio")

      const chipBairro = page.locator('[data-chip="bairro"]')
      await chipBairro.click()
      await expect(page.getByText("Sofá retrátil", { exact: true })).toHaveCount(0)

      await page.locator('[data-acao="atalho"][data-valor="negocios"]').click()
      await expect(page).toHaveURL(/\/app\/negocios$/)
      await page.goBack()

      await expect(page).toHaveURL(/\/app\/inicio$/)
      await expect(chipBairro).toHaveAttribute("data-estado", "on")
      await expect(page.getByText("Sofá retrátil", { exact: true })).toHaveCount(0)
      await expect(page.getByText("Berço com colchão", { exact: true })).toBeVisible()
    })
  })
}
