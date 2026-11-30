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
 * Manaus.
 *
 * Prova: 375, 768 e 1440, claro e escuro. Capturas em `.visual/v1-002/`.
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

const DIRETORIO_DAS_CAPTURAS = join(process.cwd(), "..", "..", ".visual", "v1-002")

async function capturar(page: Page, nome: string): Promise<void> {
  mkdirSync(DIRETORIO_DAS_CAPTURAS, { recursive: true })
  // A rolagem do app é de um contêiner interno: a captura é do elemento da tela
  // inteira, para incluir o que fica abaixo da dobra (Pedidos abertos).
  await page
    .locator('[data-tela="inicio"]')
    .screenshot({ path: join(DIRETORIO_DAS_CAPTURAS, `${nome}.png`) })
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
      await capturar(page, `inicio-${testInfo.project.name}-${tema}-sem-bairro`)
    })

    test("com bairro no perfil: Bairro filtra os anúncios do próprio bairro", async ({
      page,
    }, testInfo) => {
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
      expect(lentes).toContain("bairro")

      const larguraDaTela = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(larguraDaTela).toBeLessThanOrEqual(testInfo.project.use.viewport?.width ?? 0)
      await capturar(page, `inicio-${testInfo.project.name}-${tema}-com-bairro`)
    })

    test("chegada recente leva ao guia de chegada da cidade do perfil", async ({ page }) => {
      await simularInicio(page, COM_BAIRRO_E_CHEGADA)
      await page.goto("/app/inicio")

      await expect(page.getByText("Chegou agora em Porto Velho?")).toBeVisible()
      await page.getByRole("button", { name: "Abrir o guia de chegada" }).click()
      await expect(page).toHaveURL(/\/app\/guia$/)
    })

    test("Pedidos abertos lista só o que não tem resposta e abre o pedido", async ({ page }) => {
      await simularInicio(page, SEM_BAIRRO)
      await page.goto("/app/inicio")

      await expect(page.getByRole("heading", { name: "Pedidos abertos" })).toBeVisible()
      await expect(page.getByText("Pediatra perto do Centro?", { exact: true })).toBeVisible()
      await expect(page.getByText("Diarista confiável?", { exact: true })).toHaveCount(0)

      // O pedido abre pelo botão de resposta do cartão: é o fluxo de pergunta existente.
      await page.getByRole("button", { name: "Responder", exact: true }).click()
      await expect(page).toHaveURL(/\/app\/pergunta\/p-sem$/)
    })
  })
}
