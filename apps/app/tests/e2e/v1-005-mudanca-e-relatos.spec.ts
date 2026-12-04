import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { expect, type Page, type Route, test } from "@playwright/test"

/**
 * V1-005 — a coleção Mudança do Mercado (mês MM/AAAA, endereço pela escolha, nenhum dia) e o
 * relato privado sobre um negócio. HTTP controlado: prova a interface e o contrato de rede (o
 * que a tela manda e o que ela mostra com cada resposta). A persistência, a família, as 24 h e a
 * ocultação em `seguranca` são do pgTAP `supabase/tests/v1-005-mudanca-e-relatos.sql`.
 */
const NEGOCIO = "30000000-0000-4000-8000-000000000050"
const ANUNCIO_APROXIMADO = "b5000000-0000-4000-8000-0000000000a1"
const ANUNCIO_EXATO = "b5000000-0000-4000-8000-0000000000a2"
const ENDERECO_EXATO = "Rua das Palmeiras, 1234"
const CAPTURAS = join(process.cwd(), "..", "..", ".visual", "v1-005")
const LARGURAS_DA_EVIDENCIA = new Set(["mobile-375", "tablet-768", "desktop-1440"])
test.use({ timezoneId: "America/Sao_Paulo" })

/** O mês `MM/AAAA` daqui a `passo` meses, no fuso de Brasília (o mesmo do banco). */
function mesDaqui(passo: number): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date())
  const ano = Number(partes.find((parte) => parte.type === "year")?.value)
  const mes = Number(partes.find((parte) => parte.type === "month")?.value)
  const indice = ano * 12 + (mes - 1) + passo
  return `${String((indice % 12) + 1).padStart(2, "0")}/${Math.floor(indice / 12)}`
}
const MES_A = mesDaqui(2)
const MES_B = mesDaqui(5)

function anuncio(id: string, titulo: string, mes: string, bairro: string) {
  return {
    id,
    tipo: "item",
    titulo,
    descricao: "Em bom estado, retirada combinada.",
    precoCents: 65000,
    deal: null,
    bairro,
    cidade: "Manaus",
    localizacaoPublica: id === ANUNCIO_EXATO ? "exata" : "aproximada",
    mesDaMudanca: mes,
    status: "active",
    condicao: "used",
    categoria: "casa_moveis",
    quartos: null,
    tipoImovel: null,
    areaM2: null,
    condoFeeCents: null,
    foto: null,
    salvo: false,
    criadoEm: "2026-12-01T12:00:00.000Z",
  }
}

const ANUNCIO_PASSADO = "b5000000-0000-4000-8000-0000000000a3"
const MES_PASSADO = mesDaqui(-1)

// Só aparece em "Todos": a coleção Mudança (servidor) já esconde o mês que passou.
const ANUNCIO_DE_MES_PASSADO = anuncio(
  ANUNCIO_PASSADO,
  "Cadeira da mudança de antes",
  MES_PASSADO,
  "Adrianópolis",
)

const ANUNCIOS = [
  anuncio(ANUNCIO_APROXIMADO, "Sofá e mesa de jantar", MES_A, "Flores"),
  anuncio(ANUNCIO_EXATO, "Geladeira duplex", MES_B, "Centro"),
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
    fullPage: true,
    animations: "disabled",
  })
}

/**
 * O lançamento é só claro (`src/casca/tema.ts`): o escuro fica dormente atrás de
 * `data-tema="escuro"`. Para provar os dois temas, o escuro é imposto por um observador.
 */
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

async function semRolagemHorizontal(page: Page) {
  expect(
    await page.evaluate(() => {
      const raiz = document.querySelector<HTMLElement>("#conteudo") ?? document.documentElement
      return (
        raiz.scrollWidth <= raiz.clientWidth + 1 &&
        document.documentElement.scrollWidth <= window.innerWidth
      )
    }),
  ).toBe(true)
}

/** Serve o Mercado de Mudança e registra cada pedido e cada publicação. */
async function servirMercado(page: Page, pedidos: URL[], publicados: Record<string, unknown>[]) {
  await page.route(/\/api\/app\/mercado$/, async (rota: Route) => {
    if (rota.request().method() !== "POST") return rota.continue()
    publicados.push(rota.request().postDataJSON() as Record<string, unknown>)
    return rota.fulfill({ status: 201, json: { anuncio: { id: ANUNCIO_APROXIMADO } } })
  })
  await page.route(/\/api\/app\/mercado\?[^#]*$/, async (rota: Route) => {
    const url = new URL(rota.request().url())
    pedidos.push(url)
    const mes = url.searchParams.get("mes")
    const colecao = url.searchParams.get("colecao") === "mudanca"
    const lista = colecao
      ? ANUNCIOS.filter((item) => mes === null || item.mesDaMudanca === mes)
      : [...ANUNCIOS, ANUNCIO_DE_MES_PASSADO]
    return rota.fulfill({ json: { cidade: "Manaus", proximo: null, anuncios: lista } })
  })
  // O endereço só sai quando a escolha foi exata, como a rota de verdade faz.
  await page.route(/\/api\/app\/mercado\/(?!salvos)[0-9a-f-]{36}(?:\?[^#]*)?$/, async (rota) => {
    if (rota.request().method() !== "GET") return rota.continue()
    const id = rota.request().url().split("/").pop()?.split("?")[0] ?? ""
    const base = ANUNCIOS.find((item) => item.id === id) ?? ANUNCIOS[0]
    return rota.fulfill({
      json: {
        anuncio: {
          ...base,
          endereco: base?.id === ANUNCIO_EXATO ? ENDERECO_EXATO : null,
          donoNome: "Maria Silva",
          fotos: [],
          meu: false,
          salvo: false,
        },
      },
    })
  })
}

for (const tema of ["light", "dark"] as const) {
  test.describe(`V1-005 — Mudança em ${tema}`, () => {
    test.beforeEach(async ({ page }) => forcarTema(page, tema))

    test("a coleção mostra só MM/AAAA, filtra por mês e não mostra o dia", async ({
      page,
    }, testInfo) => {
      const pedidos: URL[] = []
      await servirMercado(page, pedidos, [])
      await page.goto("/app/mercado?aba=desapegos")
      await expect(page.locator('[data-colecoes="desapegos"]')).toBeVisible()

      // Entra na coleção pelo segmento: a URL ganha a coleção e o servidor é perguntado por ela.
      await page
        .locator('[data-colecoes="desapegos"]')
        .getByRole("button", { name: "Mudança" })
        .click()
      await expect(page).toHaveURL(/colecao=mudanca/)
      await expect(page.locator('[data-cartao="anuncio"]')).toHaveCount(2)
      const pergunta = pedidos.at(-1)
      expect(pergunta?.searchParams.get("colecao")).toBe("mudanca")
      expect(pergunta?.searchParams.get("mes")).toBeNull()

      // O cartão diz o mês e o bairro, nunca um dia.
      await expect(page.locator('[data-cartao="anuncio"]').first()).toContainText(
        `Mudança ${MES_A}`,
      )
      const corpo = (await page.locator("body").innerText()) ?? ""
      expect(corpo).not.toMatch(/\d{2}\/\d{2}\/\d{4}/)
      expect(corpo).not.toContain(ENDERECO_EXATO)
      await expect(page.locator("html")).toHaveAttribute(
        "data-tema",
        tema === "dark" ? "escuro" : "claro",
      )
      await semRolagemHorizontal(page)
      await capturar(page, `${tema}-01-colecao`, testInfo)

      // Filtra por um mês: o pedido leva `mes` e a lista recomeça.
      await page.goto(`/app/mercado?aba=desapegos&colecao=mudanca&mes=${encodeURIComponent(MES_B)}`)
      await expect(page.locator('[data-cartao="anuncio"]')).toHaveCount(1)
      await expect(page.locator('[data-filtro="mes"]')).toContainText("Mês:")
      expect(pedidos.at(-1)?.searchParams.get("mes")).toBe(MES_B)
      await capturar(page, `${tema}-02-mes`, testInfo)

      // Tirar o chip volta a todos os meses.
      await page.locator('[data-filtro="mes"]').click()
      await expect(page.locator('[data-cartao="anuncio"]')).toHaveCount(2)
      expect(pedidos.at(-1)?.searchParams.get("mes")).toBeNull()
    })

    test("em Todos, o mês que já passou não aparece como se fosse futuro", async ({
      page,
    }, testInfo) => {
      await servirMercado(page, [], [])
      await page.goto("/app/mercado?aba=desapegos")
      const antigo = page.locator('[data-cartao="anuncio"]', {
        hasText: "Cadeira da mudança de antes",
      })
      await expect(antigo).toBeVisible()
      // O cartão fica só com o local; nenhum mês passado é mostrado.
      await expect(antigo).toContainText("Adrianópolis")
      await expect(antigo).not.toContainText("Mudança")
      await expect(antigo).not.toContainText(MES_PASSADO)
      // O de mês futuro segue com o mês.
      await expect(
        page.locator('[data-cartao="anuncio"]', { hasText: "Sofá e mesa de jantar" }),
      ).toContainText(`Mudança ${MES_A}`)
      await capturar(page, `${tema}-10-todos-mes-passado`, testInfo)
    })

    test("um mês com dia na URL é ignorado, nunca repassado ao servidor", async ({ page }) => {
      const pedidos: URL[] = []
      await servirMercado(page, pedidos, [])
      await page.goto("/app/mercado?aba=desapegos&colecao=mudanca&mes=15%2F05%2F2027")
      await expect(page.locator('[data-cartao="anuncio"]')).toHaveCount(2)
      for (const pedido of pedidos) expect(pedido.searchParams.get("mes")).toBeNull()
      await expect(page.locator('[data-filtro="mes"]')).toHaveCount(0)
    })

    test("anunciar mudança: valida, e a região aproximada não envia o endereço", async ({
      page,
    }, testInfo) => {
      const publicados: Record<string, unknown>[] = []
      await servirMercado(page, [], publicados)
      await page.goto("/app/mercado?aba=desapegos&colecao=mudanca")
      await page.locator('[data-acao="anunciar-mudanca"]').click()
      const folha = page.locator('[data-fluxo="rascunho-mudanca"]')
      await expect(folha).toBeVisible()

      // Sem CEP e sem título nada sai.
      await folha.locator('[data-acao="publicar-mudanca"]').click()
      await expect(folha.getByRole("alert")).toBeVisible()
      expect(publicados).toHaveLength(0)
      await capturar(page, `${tema}-03-formulario-erro`, testInfo)

      await folha.locator("#mudanca-titulo").fill("Sofá e mesa de jantar")
      await folha.locator("#mudanca-cep").fill("69000000")
      await folha.locator("#mudanca-preco").fill("650")
      await folha.locator("#mudanca-descricao").fill("Em bom estado, retirada combinada.")

      // O endereço só aparece quando a escolha é exata; ao voltar para a aproximada some e não sai.
      await folha.getByLabel("Endereço exato").check()
      await folha.locator("#mudanca-endereco").fill(ENDERECO_EXATO)
      await folha.getByLabel(/Região aproximada/).check()
      await expect(folha.locator("#mudanca-endereco")).toHaveCount(0)
      await folha.locator('[data-acao="publicar-mudanca"]').click()

      await expect(page).toHaveURL(new RegExp(`/app/anuncio/${ANUNCIO_APROXIMADO}$`))
      expect(publicados).toHaveLength(1)
      const corpo = publicados[0] ?? {}
      expect(corpo["mesDaMudanca"]).toBe(mesDaqui(0))
      expect(corpo["localizacaoPublica"]).toBe("aproximada")
      expect(corpo["cep"]).toBe("69000000")
      expect(corpo["endereco"]).toBeUndefined()
      expect(JSON.stringify(corpo)).not.toContain("Palmeiras")
    })

    test("endereço exato exige o endereço e é enviado só nessa escolha", async ({
      page,
    }, testInfo) => {
      const publicados: Record<string, unknown>[] = []
      await servirMercado(page, [], publicados)
      await page.goto("/app/mercado?aba=desapegos&colecao=mudanca")
      await page.locator('[data-acao="anunciar-mudanca"]').click()
      const folha = page.locator('[data-fluxo="rascunho-mudanca"]')
      await folha.locator("#mudanca-titulo").fill("Geladeira duplex")
      await folha.locator("#mudanca-cep").fill("69000000")
      await folha.locator("#mudanca-preco").fill("1200")
      await folha.locator("#mudanca-descricao").fill("Funcionando, retirada combinada.")
      await folha.getByLabel("Endereço exato").check()

      // Exata sem endereço não publica.
      await folha.locator('[data-acao="publicar-mudanca"]').click()
      await expect(folha.getByRole("alert")).toContainText("endereço")
      expect(publicados).toHaveLength(0)
      await capturar(page, `${tema}-04-exata-sem-endereco`, testInfo)

      await folha.locator("#mudanca-endereco").fill(ENDERECO_EXATO)
      await folha.locator('[data-acao="publicar-mudanca"]').click()
      await expect(page).toHaveURL(/\/app\/anuncio\//)
      expect(publicados[0]).toMatchObject({
        localizacaoPublica: "exata",
        endereco: ENDERECO_EXATO,
      })
    })

    test("o detalhe da aproximada não mostra o número; o da exata mostra o escolhido", async ({
      page,
    }, testInfo) => {
      await servirMercado(page, [], [])
      await page.goto(`/app/anuncio/${ANUNCIO_APROXIMADO}`)
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
      expect(await page.content()).not.toContain(ENDERECO_EXATO)
      expect(await page.locator("body").innerText()).not.toContain("1234")
      await capturar(page, `${tema}-05-detalhe-aproximada`, testInfo)

      await page.goto(`/app/anuncio/${ANUNCIO_EXATO}`)
      await expect(page.getByText(ENDERECO_EXATO)).toBeVisible()
      await capturar(page, `${tema}-06-detalhe-exata`, testInfo)
    })
  })

  test.describe(`V1-005 — relato privado em ${tema}`, () => {
    test.beforeEach(async ({ page }) => forcarTema(page, tema))

    const ficha = {
      id: NEGOCIO,
      nome: "Chaveiro Rápido",
      categoria: "assistencia_tecnica",
      categoriaNome: "Assistência técnica",
      descricao: "Abertura de portas e cópias de chave.",
      // COLD-001: o parser do app é estrito e a ficha traz estes campos.
      reivindicado: true,
      indicacoes: 0,
      salvo: false,
      instagram: null,
      linkExterno: null,
      telefone: null,
      telefoneSecundario: null,
      cidade: "Manaus",
      podePedir: true,
      foto: null,
      fotoDescricao: null,
      servicos: [],
      horario: null,
      bairros: [],
    }

    async function simular(page: Page, podePedir = true, reivindicado = true) {
      await page.route(new RegExp(`/api/app/negocios/${NEGOCIO}(?:\\?|$)`), (rota) =>
        rota.fulfill({ json: { negocio: { ...ficha, podePedir, reivindicado } } }),
      )
      await page.route(new RegExp(`/api/app/negocios/${NEGOCIO}/notas(?:\\?|$)`), (rota) =>
        rota.fulfill({ json: { notas: [], proximo: null } }),
      )
    }

    test("relata sem conversa prévia: valida, envia só categoria e texto, e não promete", async ({
      page,
    }, testInfo) => {
      await simular(page)
      const enviados: Record<string, unknown>[] = []
      await page.route(new RegExp(`/api/app/negocios/${NEGOCIO}/relatos$`), (rota) => {
        enviados.push(rota.request().postDataJSON() as Record<string, unknown>)
        return rota.fulfill({
          status: 201,
          json: { relato: { id: "90000000-0000-4000-8000-0000000000a1" } },
        })
      })
      await page.goto(`/app/negocio/${NEGOCIO}`)
      await expect(page.getByRole("heading", { level: 1, name: "Chaveiro Rápido" })).toBeVisible()
      const bloco = page.locator('[data-bloco="relato"]')
      await bloco.scrollIntoViewIfNeeded()
      await capturar(page, `${tema}-07-relato-fechado`, testInfo)

      await bloco.locator('[data-acao="relatar-negocio"]').click()
      const formulario = page.locator('[data-formulario="relato"]')
      await expect(formulario).toBeVisible()

      // Sem escolher o assunto nada sai.
      await formulario.getByRole("button", { name: "Enviar relato" }).click()
      await expect(formulario.getByRole("alert")).toContainText("Escolha o assunto")
      expect(enviados).toHaveLength(0)
      await capturar(page, `${tema}-08-relato-aberto`, testInfo)

      await formulario.getByLabel(/Assédio/).check()
      await formulario.getByLabel(/O que aconteceu/).fill("Insistiu em visitar a casa sozinho.")
      await formulario.getByRole("button", { name: "Enviar relato" }).click()

      await expect(page.locator('[data-estado="relato-enviado"]')).toHaveText(
        "Relato enviado. A equipe do Bivaque vai analisar.",
      )
      expect(enviados).toEqual([
        { categoria: "assedio", explicacao: "Insistiu em visitar a casa sozinho." },
      ])
      // A tela não afirma prazo, retirada do ar nem contagem de pessoas.
      const texto = await bloco.innerText()
      expect(texto).not.toMatch(/24\s*h|horas|prazo|retirad|ocult|outras pessoas/i)
      await semRolagemHorizontal(page)
      await capturar(page, `${tema}-09-relato-enviado`, testInfo)
    })

    test("a duplicata e a falha mostram a frase do servidor e preservam o texto", async ({
      page,
    }) => {
      await simular(page)
      let resposta: { status: number; json: Record<string, unknown> } = {
        status: 409,
        json: { erro: "ja-relatado", mensagem: "Você já relatou este negócio." },
      }
      await page.route(new RegExp(`/api/app/negocios/${NEGOCIO}/relatos$`), (rota) =>
        rota.fulfill(resposta),
      )
      await page.goto(`/app/negocio/${NEGOCIO}`)
      await page.locator('[data-acao="relatar-negocio"]').click()
      const formulario = page.locator('[data-formulario="relato"]')
      await formulario.getByLabel(/Segurança/).check()
      await formulario.getByLabel(/O que aconteceu/).fill("Texto que deve ficar.")
      await formulario.getByRole("button", { name: "Enviar relato" }).click()
      await expect(formulario.getByRole("alert")).toContainText("Você já relatou este negócio.")
      await expect(formulario.getByLabel(/O que aconteceu/)).toHaveValue("Texto que deve ficar.")

      resposta = { status: 503, json: { erro: "escrita-indisponivel" } }
      await formulario.getByRole("button", { name: "Enviar relato" }).click()
      await expect(formulario.getByRole("alert")).toContainText("Não foi possível enviar")
      await expect(formulario.getByLabel(/O que aconteceu/)).toHaveValue("Texto que deve ficar.")
    })

    test("o dono do negócio (sem podePedir) não vê o bloco de relato", async ({ page }) => {
      await simular(page, false)
      await page.goto(`/app/negocio/${NEGOCIO}`)
      await expect(page.getByRole("heading", { level: 1, name: "Chaveiro Rápido" })).toBeVisible()
      await expect(page.locator('[data-bloco="relato"]')).toHaveCount(0)
    })

    test("a ficha comunitária (sem dono, sem podePedir) se relata como qualquer outra", async ({
      page,
    }) => {
      await simular(page, false, false)
      await page.goto(`/app/negocio/${NEGOCIO}`)
      await expect(page.getByRole("heading", { level: 1, name: "Chaveiro Rápido" })).toBeVisible()
      await expect(page.locator('[data-bloco="relato"]')).toHaveCount(1)
    })
  })
}
