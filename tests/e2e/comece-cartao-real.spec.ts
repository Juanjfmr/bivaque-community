import { expect, type Page, test } from "@playwright/test"
import { MEMBRO_SEMEADO, semearSessaoDeMembro } from "./entrada-real-ajuda"

// COMECE-002 — prova do cartão "Comece no Bivaque" no navegador.
//
// Todas as cinco fontes são respondidas com dados SINTÉTICOS e o cookie é o da
// persona semeada do stack local. Nenhum CPF, e-mail, foto, vínculo ou dado real
// entra neste spec; o banco não é escrito e a stack compartilhada não é usada.
//
// As rotas de foto, avisos, negócio e perfil já existem na candidata; a rota de
// Família ainda não publica `vinculoAceito`, então ela é simulada até a
// integração do Backend. A execução completa fica para a revisão integrada.
//
// Pré-requisito para executar: Next servindo `/app` em 127.0.0.1:3000 com o
// build do app exportado (`npx pnpm@11.18.0 build`) e o Supabase local com seed.

const ROTA_INICIO = "/app/inicio"
const CARTAO = 'section[aria-labelledby="comece-no-bivaque"]'

/** Botão dentro do cartão: a Início tem outros controles com os mesmos rótulos. */
function item(page: Page, nome: string) {
  return page.locator(CARTAO).getByRole("button", { name: nome, exact: true })
}

type Fontes = {
  foto: boolean
  vinculoAceito: boolean
  negocio: boolean
  avisosConfigurado: boolean
  grupos: number
}

// Imagens minúsculas, inventadas apenas para o input e a prévia da Folha.
const IMG_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64",
)
const IMG_JPG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
])
const URL_DA_FOTO =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=="

function canais(ligados: boolean) {
  return (["comments", "events", "product_news", "indications", "messages"] as const).flatMap(
    (notificationType) =>
      (["in_app", "email", "push"] as const).map((channel) => ({
        notificationType,
        channel,
        enabled: ligados,
      })),
  )
}

/** Registra as cinco fontes e devolve o estado mutável para provar cada transição. */
async function simularFontes(page: Page, iniciais: Fontes): Promise<Fontes> {
  const fontes: Fontes = { ...iniciais }

  await page.route(/\/api\/app\/voce\/avatar$/, (rota) => {
    const metodo = rota.request().method()
    if (metodo === "POST") {
      fontes.foto = true
      return rota.fulfill({ status: 200, json: { ok: true } })
    }
    if (metodo === "DELETE") {
      fontes.foto = false
      return rota.fulfill({ status: 200, json: { ok: true } })
    }
    return rota.fulfill({
      status: 200,
      json: { temFoto: fontes.foto, url: fontes.foto ? URL_DA_FOTO : null },
    })
  })

  await page.route(/\/api\/app\/voce\/familia$/, (rota) =>
    rota.fulfill({
      status: 200,
      json: {
        vinculoAceito: fontes.vinculoAceito,
        familia: {
          podeConvidar: true,
          pendentes: fontes.vinculoAceito
            ? []
            : [
                {
                  id: "convite-sintetico",
                  emailMascarado: "fa***@exemplo.invalid",
                  criadoEm: "2026-11-28T00:00:00Z",
                  expiraEm: "2026-12-05T00:00:00Z",
                },
              ],
        },
      },
    }),
  )

  await page.route(/\/api\/app\/voce$/, (rota) =>
    rota.fulfill({
      status: 200,
      json: {
        perfil: {
          nome: "Ana Sintética",
          bio: null,
          cidade: { id: "cidade-sintetica", nome: "Manaus" },
          outbound: null,
          localizacao: { cep: "69020-000", definida: true },
          distanciaDisponivel: true,
        },
        contagens: { salvos: 0, anuncios: 0, perguntas: 0, grupos: fontes.grupos },
        conta: { exclusaoPendente: false },
      },
    }),
  )

  await page.route(/\/api\/app\/prestador\/conta$/, (rota) =>
    rota.fulfill({
      status: 200,
      json: {
        conta: {
          email: null,
          temFicha: fontes.negocio,
          telefone: null,
          telefonePublico: false,
        },
      },
    }),
  )

  await page.route(/\/api\/app\/avisos\/preferencias$/, (rota) =>
    rota.fulfill({
      status: 200,
      json: {
        configurado: fontes.avisosConfigurado,
        preferencias: {
          comments: false,
          events: false,
          productNews: false,
          indications: false,
          messages: false,
          resumoCidade: "off",
          channels: canais(false),
        },
      },
    }),
  )

  return fontes
}

test.describe("F02 — cartão Comece no Bivaque (dados sintéticos)", { tag: "@stateful" }, () => {
  test.beforeEach(async ({ context }) => {
    await semearSessaoDeMembro(context, MEMBRO_SEMEADO)
  })

  test("0 de 5 e avisos salvos com tudo desligado contam como um item", async ({ page }) => {
    const fontes = await simularFontes(page, {
      foto: false,
      vinculoAceito: false,
      negocio: false,
      avisosConfigurado: false,
      grupos: 0,
    })
    await page.goto(ROTA_INICIO)
    await expect(page.getByRole("heading", { name: "Comece no Bivaque: 0 de 5" })).toBeVisible({
      timeout: 30_000,
    })

    fontes.avisosConfigurado = true
    await page.reload()
    await expect(page.getByRole("heading", { name: "Comece no Bivaque: 1 de 5" })).toBeVisible({
      timeout: 30_000,
    })
    await expect(item(page, "Avisos")).toBeVisible()
  })

  test("foto enviada em PNG, trocada por JPG e removida", async ({ page }) => {
    await simularFontes(page, {
      foto: false,
      vinculoAceito: false,
      negocio: false,
      avisosConfigurado: false,
      grupos: 0,
    })
    await page.goto(ROTA_INICIO)
    await expect(page.getByRole("heading", { name: "Comece no Bivaque: 0 de 5" })).toBeVisible({
      timeout: 30_000,
    })

    await item(page, "Foto").click()
    await expect(page.getByRole("heading", { name: "Sua foto" })).toBeVisible()
    await page.getByLabel("Escolher imagem de perfil").setInputFiles({
      name: "foto-sintetica.png",
      mimeType: "image/png",
      buffer: IMG_PNG,
    })
    const envio = page.waitForResponse(
      (resposta) =>
        resposta.url().includes("/api/app/voce/avatar") && resposta.request().method() === "POST",
    )
    await page.getByRole("button", { name: "Enviar foto" }).click()
    expect((await envio).status(), "POST /api/app/voce/avatar").toBe(200)
    await expect(page.getByRole("heading", { name: "Comece no Bivaque: 1 de 5" })).toBeVisible({
      timeout: 30_000,
    })

    // A troca de formato não pode contar duas fotos: continua 1 de 5.
    await item(page, "Foto").click()
    await page.getByLabel("Escolher imagem de perfil").setInputFiles({
      name: "foto-sintetica.jpg",
      mimeType: "image/jpeg",
      buffer: IMG_JPG,
    })
    const troca = page.waitForResponse(
      (resposta) =>
        resposta.url().includes("/api/app/voce/avatar") && resposta.request().method() === "POST",
    )
    await page.getByRole("button", { name: "Enviar foto" }).click()
    expect((await troca).status(), "troca PNG por JPG").toBe(200)
    await expect(page.getByRole("heading", { name: "Comece no Bivaque: 1 de 5" })).toBeVisible({
      timeout: 30_000,
    })

    await item(page, "Foto").click()
    const remocao = page.waitForResponse(
      (resposta) =>
        resposta.url().includes("/api/app/voce/avatar") && resposta.request().method() === "DELETE",
    )
    await page.getByRole("button", { name: "Remover foto" }).click()
    expect((await remocao).status(), "DELETE /api/app/voce/avatar").toBe(200)
    await expect(page.getByRole("heading", { name: "Comece no Bivaque: 0 de 5" })).toBeVisible({
      timeout: 30_000,
    })
  })

  test("vínculo familiar aceito conta; convite pendente não conta", async ({ page }) => {
    const fontes = await simularFontes(page, {
      foto: false,
      vinculoAceito: false,
      negocio: false,
      avisosConfigurado: false,
      grupos: 0,
    })
    await page.goto(ROTA_INICIO)
    await expect(page.getByRole("heading", { name: "Comece no Bivaque: 0 de 5" })).toBeVisible({
      timeout: 30_000,
    })
    await item(page, "Família").click()
    await expect(page).toHaveURL(/\/app\/voce$/, { timeout: 20_000 })
    await expect(page.locator("#familia")).toBeVisible({ timeout: 20_000 })

    fontes.vinculoAceito = true
    await page.goto(ROTA_INICIO)
    await expect(page.getByRole("heading", { name: "Comece no Bivaque: 1 de 5" })).toBeVisible({
      timeout: 30_000,
    })
  })

  test("negócio e grupos contam e os atalhos levam às ações", async ({ page }) => {
    await simularFontes(page, {
      foto: false,
      vinculoAceito: false,
      negocio: true,
      avisosConfigurado: false,
      grupos: 1,
    })
    await page.goto(ROTA_INICIO)
    await expect(page.getByRole("heading", { name: "Comece no Bivaque: 2 de 5" })).toBeVisible({
      timeout: 30_000,
    })
    await item(page, "Meu negócio").click()
    await expect(page).toHaveURL(/\/app\/meu-negocio$/)

    await page.goto(ROTA_INICIO)
    await item(page, "Mais grupos").click()
    await expect(page).toHaveURL(/\/app\/comunidade$/)
  })

  test("5 de 5 esconde o cartão; dispensa esconde e persiste ao recarregar", async ({ page }) => {
    const fontes = await simularFontes(page, {
      foto: true,
      vinculoAceito: true,
      negocio: true,
      avisosConfigurado: true,
      grupos: 1,
    })
    await page.goto(ROTA_INICIO)
    await expect(page.getByRole("heading", { level: 1, name: /Sua rede em/ })).toBeVisible({
      timeout: 30_000,
    })
    const titulo = page.getByRole("heading", { name: /Comece no Bivaque/ })
    await expect(titulo).toHaveCount(0, { timeout: 30_000 })

    fontes.foto = false
    await page.goto(ROTA_INICIO)
    await expect(page.getByRole("heading", { name: "Comece no Bivaque: 4 de 5" })).toBeVisible({
      timeout: 30_000,
    })
    await item(page, "Dispensar Comece no Bivaque").click()
    await expect(titulo).toHaveCount(0)
    await page.reload()
    await expect(titulo).toHaveCount(0)
  })
})
