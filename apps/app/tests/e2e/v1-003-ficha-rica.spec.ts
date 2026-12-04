import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { expect, type Page, type Route, test } from "@playwright/test"

/**
 * V1-003 — ficha de negócio rica (horário, bairros, preço em BRL e notas datadas da
 * vizinhança) e a edição em Meu negócio. HTTP controlado: prova a interface e o contrato
 * de rede (o que a tela manda e o que ela mostra com cada resposta). A persistência e a RLS
 * são do pgTAP `supabase/tests/v1-003-ficha-rica.sql`.
 */
const FICHA = "30000000-0000-4000-8000-000000000010"
const NOTA_A = "50000000-0000-4000-8000-0000000000a1"
const NOTA_B = "50000000-0000-4000-8000-0000000000a2"
const NOTA_NOVA = "50000000-0000-4000-8000-0000000000a3"
const SERVICO_A = "30000000-0000-4000-8000-0000000000a1"
const SERVICO_B = "30000000-0000-4000-8000-0000000000a2"
// A data da nota usa o fuso do aparelho; fixar o fuso do navegador deixa o dia esperado
// determinístico, em qualquer máquina e no CI.
test.use({ timezoneId: "America/Manaus" })

const CAPTURAS = join(process.cwd(), "..", "..", ".visual", "v1-003")
const LARGURAS_DA_EVIDENCIA = new Set(["mobile-375", "tablet-768", "desktop-1440"])

type Nota = { id: string; texto: string; criadaEm: string; minha: boolean }

const publico = {
  id: FICHA,
  nome: "Marmitas da Ju",
  categoria: "alimentacao",
  categoriaNome: "Alimentação",
  descricao: "Comida caseira para a semana toda.",
  cidade: "Manaus",
  podePedir: true,
  salvo: false,
  reivindicado: true,
  indicacoes: 0,
  instagram: null,
  linkExterno: null,
  telefone: null,
  telefoneSecundario: null,
  foto: null,
  fotoDescricao: null,
  servicos: [
    {
      id: SERVICO_A,
      titulo: "Marmita do dia",
      descricao: "Arroz, feijão e mistura.",
      precoCentavos: 2590,
    },
    { id: SERVICO_B, titulo: "Doce sob encomenda", descricao: null, precoCentavos: null },
  ],
  horario: "Seg a sex, 8h às 18h\nSáb, 8h às 12h",
  bairros: ["Centro", "Adrianópolis", "Parque 10"],
}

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
 * O lançamento é só claro (`src/casca/tema.ts`): o app força `data-tema="claro"` e o escuro
 * fica dormente atrás de `data-tema="escuro"`. Para provar os dois temas, o escuro é
 * imposto aqui por um observador que devolve `escuro` quando a casca grava `claro`.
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
    // O script roda antes de o <html> existir: espera por ele.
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

/** O app rola dentro de #conteudo: leva o fim da tela à vista antes da captura. */
async function rolarAoFim(page: Page) {
  await page.locator("#conteudo").evaluate((elemento) => {
    elemento.scrollTop = elemento.scrollHeight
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

async function simularFicha(page: Page, ficha: Record<string, unknown> = publico) {
  await page.route(new RegExp(`/api/app/negocios/${FICHA}(?:\\?|$)`), (rota) =>
    rota.fulfill({ json: { negocio: ficha } }),
  )
}

for (const tema of ["light", "dark"] as const) {
  test.describe(`V1-003 — ficha pública rica em ${tema}`, () => {
    test.beforeEach(async ({ page }) => forcarTema(page, tema))

    test("ficha comunitária chama por WhatsApp e envia pedido de remoção", async ({ page }) => {
      await simularFicha(page, {
        ...publico,
        reivindicado: false,
        podePedir: false,
        telefone: "+5592999999999",
        indicacoes: 2,
      })
      let corpo: unknown
      await page.route(`**/api/app/negocios/${FICHA}/reivindicacao`, async (rota) => {
        corpo = rota.request().postDataJSON()
        await rota.fulfill({ status: 202, json: { recebido: true } })
      })
      let salvo = false
      await page.route(`**/api/app/negocios/${FICHA}/salvo`, async (rota) => {
        salvo = rota.request().method() === "POST"
        await rota.fulfill({ json: { salvo } })
      })
      await page.goto(`/app/negocio/${FICHA}`)
      await page.getByRole("button", { name: "Salvar negócio" }).click()
      await expect(page.getByRole("button", { name: "Remover dos salvos" })).toBeVisible()
      expect(salvo).toBe(true)
      await expect(page.getByRole("link", { name: "Chamar no WhatsApp" })).toHaveAttribute(
        "href",
        "https://wa.me/5592999999999",
      )
      await expect(page.getByRole("link", { name: "Pedir orçamento" })).toHaveCount(0)
      await page.getByRole("button", { name: "Assumir ou remover" }).click()
      await page.getByLabel("O que deseja fazer?").selectOption("remover")
      await page.getByLabel("Seu contato").fill("pessoa@example.invalid")
      await page.getByLabel("Mensagem (opcional)").fill("Solicito a remoção")
      await page.getByRole("button", { name: "Enviar solicitação" }).click()
      await expect(
        page.getByRole("status").filter({ hasText: "Recebemos sua solicitação" }),
      ).toBeVisible()
      expect(corpo).toEqual({
        tipo: "remover",
        contato: "pessoa@example.invalid",
        mensagem: "Solicito a remoção",
      })
    })

    test("mostra horário, bairros, preço em BRL e notas datadas, sem autor", async ({
      page,
    }, testInfo) => {
      await simularFicha(page)
      const notas: Nota[] = [
        {
          id: NOTA_A,
          texto: "Entrega rápida no Centro.",
          criadaEm: "2026-11-28T15:00:00Z",
          minha: false,
        },
        {
          id: NOTA_B,
          texto: "Tempero de casa, recomendo.",
          criadaEm: "2026-11-20T15:00:00Z",
          minha: true,
        },
      ]
      await page.route(new RegExp(`/api/app/negocios/${FICHA}/notas(?:\\?|$)`), (rota) =>
        rota.fulfill({ json: { notas, proximo: null } }),
      )
      await page.goto(`/app/negocio/${FICHA}`)
      await expect(page.getByRole("heading", { level: 1, name: "Marmitas da Ju" })).toBeVisible()
      await expect(page.locator("html")).toHaveAttribute(
        "data-tema",
        tema === "dark" ? "escuro" : "claro",
      )

      // Horário (as duas linhas, como o dono escreveu).
      await expect(page.locator('[data-campo="horario"]')).toContainText("Seg a sex, 8h às 18h")
      await expect(page.locator('[data-campo="horario"]')).toContainText("Sáb, 8h às 12h")
      // Preço em BRL só onde há preço; o item sem preço não mostra valor nenhum.
      await expect(page.locator(`[data-servico="${SERVICO_A}"]`)).toContainText("R$ 25,90")
      await expect(page.locator(`[data-servico="${SERVICO_B}"]`)).not.toContainText("R$")
      // Bairros atendidos ao lado da cidade.
      await expect(page.locator('[data-lista="onde-atende"]')).toContainText("Manaus")
      await expect(page.locator('[data-bairro="Adrianópolis"]')).toBeVisible()
      await expect(page.locator("[data-bairro]")).toHaveCount(3)
      // Notas com data, e nenhuma referência a autor.
      const lista = page.locator('[data-lista="notas"]')
      await expect(lista.locator("li")).toHaveCount(2)
      await expect(lista).toContainText("Entrega rápida no Centro.")
      await expect(lista.locator(`[data-nota="${NOTA_A}"] time`)).toHaveText("28 de nov. de 2026")
      // Nota alheia só oferece "Denunciar" (nunca "Apagar"); a própria só "Apagar".
      const alheia = lista.locator(`[data-nota="${NOTA_A}"]`).getByRole("button")
      await expect(alheia).toHaveCount(1)
      await expect(alheia).toContainText("Denunciar")
      const propria = lista.locator(`[data-nota="${NOTA_B}"]`).getByRole("button")
      await expect(propria).toHaveCount(1)
      await expect(propria).toContainText("Apagar")
      await semRolagemHorizontal(page)
      await capturar(page, `${tema}-01-ficha`, testInfo)
      await rolarAoFim(page)
      await capturar(page, `${tema}-01b-ficha-notas`, testInfo)
    })

    test("deixa uma nota, apaga a própria e respeita os limites do servidor", async ({
      page,
    }, testInfo) => {
      await simularFicha(page)
      let notas: Nota[] = [
        {
          id: NOTA_A,
          texto: "Entrega rápida no Centro.",
          criadaEm: "2026-11-28T15:00:00Z",
          minha: false,
        },
      ]
      const enviados: unknown[] = []
      const apagados: string[] = []
      let recusar: { status: number; json: unknown } | null = null
      await page.route(
        new RegExp(`/api/app/negocios/${FICHA}/notas(?:\\?|$)`),
        async (rota: Route) => {
          if (rota.request().method() === "GET")
            return rota.fulfill({ json: { notas, proximo: null } })
          enviados.push(rota.request().postDataJSON())
          if (recusar !== null) return rota.fulfill(recusar)
          const nova: Nota = {
            id: NOTA_NOVA,
            texto: (rota.request().postDataJSON() as { texto: string }).texto,
            criadaEm: "2026-11-30T15:00:00Z",
            minha: true,
          }
          notas = [nova, ...notas]
          return rota.fulfill({ status: 201, json: { nota: nova } })
        },
      )
      await page.route(new RegExp(`/api/app/negocios/${FICHA}/notas/${NOTA_NOVA}$`), (rota) => {
        apagados.push(rota.request().method())
        notas = notas.filter((nota) => nota.id !== NOTA_NOVA)
        return rota.fulfill({ json: { removida: NOTA_NOVA } })
      })

      await page.goto(`/app/negocio/${FICHA}`)
      const campo = page.getByLabel("Deixe uma nota para a vizinhança")
      await expect(campo).toBeVisible()

      // Curta demais: a tela explica e não manda nada.
      await campo.fill("ab")
      await page.getByRole("button", { name: "Publicar nota" }).click()
      await expect(page.getByRole("alert")).toContainText("3 a 500 caracteres")
      expect(enviados).toHaveLength(0)

      // Limite do servidor: a frase dele aparece e o texto fica no campo.
      recusar = {
        status: 429,
        json: {
          erro: "limite",
          mensagem: "Você já deixou três notas neste negócio.",
        },
      }
      await campo.fill("Chegou quentinha.")
      await page.getByRole("button", { name: "Publicar nota" }).click()
      await expect(page.getByRole("alert")).toContainText("três notas neste negócio")
      await expect(campo).toHaveValue("Chegou quentinha.")

      // Sucesso: a nota entra no topo, com a data de hoje e só o texto no corpo da requisição.
      recusar = null
      await page.getByRole("button", { name: "Publicar nota" }).click()
      await expect(page.getByRole("status")).toContainText("Sua nota foi publicada.")
      await expect(campo).toHaveValue("")
      await expect(page.locator('[data-lista="notas"] li').first()).toContainText(
        "Chegou quentinha.",
      )
      await expect(page.locator(`[data-nota="${NOTA_NOVA}"] time`)).toHaveText("30 de nov. de 2026")
      expect(enviados.at(-1)).toEqual({ texto: "Chegou quentinha." })
      await page.reload()
      await expect(page.locator(`[data-nota="${NOTA_NOVA}"]`)).toBeVisible()
      await rolarAoFim(page)
      await capturar(page, `${tema}-02-nota-publicada`, testInfo)

      // Apagar é em dois passos e só vale para a própria nota.
      await page.getByRole("button", { name: /Apagar minha nota/ }).click()
      await expect(page.getByRole("button", { name: "Apagar mesmo" })).toBeVisible()
      await page.getByRole("button", { name: "Manter" }).click()
      expect(apagados).toHaveLength(0)
      await page.getByRole("button", { name: /Apagar minha nota/ }).click()
      await page.getByRole("button", { name: "Apagar mesmo" }).click()
      await expect(page.getByRole("status")).toContainText("Sua nota foi apagada.")
      await expect(page.locator(`[data-nota="${NOTA_NOVA}"]`)).toHaveCount(0)
      expect(apagados).toEqual(["DELETE"])
    })

    test("falha ao ler as notas não vira 'nenhuma nota' e tem nova tentativa", async ({
      page,
    }, testInfo) => {
      await simularFicha(page)
      let tentativas = 0
      await page.route(new RegExp(`/api/app/negocios/${FICHA}/notas(?:\\?|$)`), (rota) => {
        tentativas += 1
        return tentativas === 1
          ? rota.fulfill({ status: 503, json: { erro: "leitura-indisponivel" } })
          : rota.fulfill({
              json: {
                notas: [
                  {
                    id: NOTA_A,
                    texto: "Voltou a carregar.",
                    criadaEm: "2026-11-28T15:00:00Z",
                    minha: false,
                  },
                ],
                proximo: null,
              },
            })
      })
      await page.goto(`/app/negocio/${FICHA}`)
      await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible()
      await expect(page.locator('[data-estado="sem-notas"]')).toHaveCount(0)
      await expect(page.locator('[data-estado="falha-das-notas"]')).toBeVisible()
      // A falha é do bloco: a tela continua com um só título.
      await expect(page.locator("h1")).toHaveCount(1)
      // A ficha continua inteira: a falha é só do bloco de notas.
      await expect(page.locator('[data-campo="horario"]')).toBeVisible()
      await rolarAoFim(page)
      await capturar(page, `${tema}-03-notas-com-falha`, testInfo)
      await page.getByRole("button", { name: "Tentar de novo" }).click()
      await expect(page.locator('[data-lista="notas"]')).toContainText("Voltou a carregar.")
    })

    test("denuncia a nota de outra pessoa: motivo, envio, duplicata e falha", async ({
      page,
    }, testInfo) => {
      await simularFicha(page)
      await page.route(new RegExp(`/api/app/negocios/${FICHA}/notas(?:\\?|$)`), (rota) =>
        rota.fulfill({
          json: {
            notas: [
              {
                id: NOTA_A,
                texto: "Nota que incomoda.",
                criadaEm: "2026-11-28T15:00:00Z",
                minha: false,
              },
            ],
            proximo: null,
          },
        }),
      )
      const enviados: Record<string, unknown>[] = []
      let resposta: { status: number; json: Record<string, unknown> } = {
        status: 201,
        json: { denuncia: { id: "90000000-0000-4000-8000-000000000001" } },
      }
      await page.route(/\/api\/app\/denuncias$/, (rota) => {
        enviados.push(rota.request().postDataJSON() as Record<string, unknown>)
        return rota.fulfill(resposta)
      })
      await page.goto(`/app/negocio/${FICHA}`)
      await page.getByRole("button", { name: /Denunciar a nota de/ }).click()
      const formulario = page.locator('[data-formulario="denunciar-nota"]')
      await expect(formulario).toBeVisible()
      // Sem motivo não envia.
      await expect(formulario.getByRole("button", { name: "Enviar denúncia" })).toBeDisabled()
      await formulario.getByLabel("Conteúdo inadequado").check()
      await formulario.getByLabel("Explicação (opcional)").fill("Linguagem ofensiva.")
      await capturar(page, `${tema}-08-denunciar-nota`, testInfo)

      // Falha: a mensagem do servidor aparece e o formulário continua aberto, com os dados.
      resposta = {
        status: 409,
        json: {
          erro: "ja-denunciado",
          mensagem: "Você já denunciou este conteúdo. A denúncia anterior segue em análise.",
        },
      }
      await formulario.getByRole("button", { name: "Enviar denúncia" }).click()
      await expect(formulario.getByRole("alert")).toContainText("já denunciou")
      await expect(formulario.getByLabel("Explicação (opcional)")).toHaveValue(
        "Linguagem ofensiva.",
      )

      resposta = {
        status: 201,
        json: { denuncia: { id: "90000000-0000-4000-8000-000000000001" } },
      }
      await formulario.getByRole("button", { name: "Enviar denúncia" }).click()
      await expect(page.getByRole("status")).toContainText("Denúncia enviada.")
      await expect(formulario).toHaveCount(0)
      expect(enviados.at(-1)).toEqual({
        tipo: "provider_neighbor_note",
        alvo: NOTA_A,
        motivo: "conteudo-inadequado",
        explicacao: "Linguagem ofensiva.",
      })
      // Nada do autor viaja: só o tipo, o id da nota, o motivo e o texto da pessoa.
      expect(JSON.stringify(enviados)).not.toMatch(/autor|author/i)
    })

    test("na ficha do próprio negócio lê as notas e não oferece o formulário", async ({
      page,
    }, testInfo) => {
      await simularFicha(page, { ...publico, podePedir: false, horario: null, bairros: [] })
      await page.route(new RegExp(`/api/app/negocios/${FICHA}/notas(?:\\?|$)`), (rota) =>
        rota.fulfill({ json: { notas: [], proximo: null } }),
      )
      await page.goto(`/app/negocio/${FICHA}`)
      await expect(page.locator('[data-estado="sem-notas"]')).toBeVisible()
      await expect(page.getByLabel("Deixe uma nota para a vizinhança")).toHaveCount(0)
      await expect(page.getByText("quem comenta são os outros moradores")).toBeVisible()
      // Sem horário e sem bairros, as seções somem em vez de mostrar vazio.
      await expect(page.locator('[data-campo="horario"]')).toHaveCount(0)
      await expect(page.locator("[data-bairro]")).toHaveCount(0)
      await rolarAoFim(page)
      await capturar(page, `${tema}-04-ficha-propria`, testInfo)
    })
  })

  test.describe(`V1-003 — Meu negócio em ${tema}`, () => {
    test.beforeEach(async ({ page }) => forcarTema(page, tema))

    test("edita horário, bairros e preço e mostra o que o banco guardou", async ({
      page,
    }, testInfo) => {
      let detalhes = { horario: null as string | null, bairros: [] as string[] }
      let servicos = [
        {
          id: SERVICO_A,
          titulo: "Marmita do dia",
          descricao: null as string | null,
          precoCentavos: null as number | null,
        },
      ]
      const patches: Record<string, unknown>[] = []
      const negocio = () => ({
        id: FICHA,
        nome: "Marmitas da Ju",
        categoria: "alimentacao",
        categoriaNome: "Alimentação",
        descricao: "Comida caseira.",
        servicos,
        fotos: [],
        ...detalhes,
      })
      await page.route(/\/api\/app\/negocio(?:\?|$)/, (rota) =>
        rota.fulfill({
          json: {
            negocio: negocio(),
            categorias: [{ id: "alimentacao", nome: "Alimentação" }],
            tipoDaConta: "membro",
          },
        }),
      )
      let falharDetalhes = true
      await page.route(/\/api\/app\/negocio\/detalhes$/, (rota) => {
        const corpo = rota.request().postDataJSON() as { horario: string | null; bairros: string[] }
        patches.push(corpo)
        if (falharDetalhes)
          return rota.fulfill({ status: 503, json: { erro: "escrita-indisponivel" } })
        // O banco normaliza: tira repetidos e espaços.
        detalhes = {
          horario: corpo.horario,
          bairros: [...new Map(corpo.bairros.map((b) => [b.toLowerCase(), b])).values()],
        }
        return rota.fulfill({ json: { detalhes } })
      })
      await page.route(new RegExp(`/api/app/negocio/catalogo/${SERVICO_A}$`), (rota) => {
        const corpo = rota.request().postDataJSON() as { precoCentavos: number | null }
        patches.push(corpo)
        servicos = servicos.map((item) => ({ ...item, precoCentavos: corpo.precoCentavos }))
        return rota.fulfill({ json: { servicos } })
      })
      await page.route(/\/api\/app\/negocio\/catalogo$/, (rota) => {
        const corpo = rota.request().postDataJSON() as {
          titulo: string
          precoCentavos: number | null
        }
        patches.push(corpo)
        servicos = [
          ...servicos,
          {
            id: SERVICO_B,
            titulo: corpo.titulo,
            descricao: null,
            precoCentavos: corpo.precoCentavos,
          },
        ]
        return rota.fulfill({ status: 201, json: { servicos } })
      })

      await page.goto("/app/meu-negocio")
      await expect(page.getByRole("heading", { name: "Atendimento" })).toBeVisible()
      await expect(page.locator("html")).toHaveAttribute(
        "data-tema",
        tema === "dark" ? "escuro" : "claro",
      )

      // Horário grande demais: a tela recusa sem chamar o servidor.
      await page.getByLabel("Horário de atendimento (opcional)").fill("a".repeat(241))
      await page.getByRole("button", { name: "Salvar atendimento" }).click()
      await expect(page.getByRole("alert")).toContainText("240 caracteres")
      expect(patches).toHaveLength(0)

      // Falha do servidor: o que foi digitado continua nos campos.
      await page.getByLabel("Horário de atendimento (opcional)").fill("Seg a sex, 8h às 18h")
      await page.getByLabel("Bairros atendidos (opcional)").fill("Centro, centro, Adrianópolis ,")
      await page.getByRole("button", { name: "Salvar atendimento" }).click()
      await expect(page.getByRole("alert")).toContainText("Seus dados continuam preenchidos")
      await expect(page.getByLabel("Horário de atendimento (opcional)")).toHaveValue(
        "Seg a sex, 8h às 18h",
      )
      await capturar(page, `${tema}-05-meu-negocio-falha`, testInfo)

      falharDetalhes = false
      await page.getByRole("button", { name: "Salvar atendimento" }).click()
      await expect(page.getByRole("status")).toContainText("Horário e bairros salvos.")
      expect(patches.at(-1)).toEqual({
        horario: "Seg a sex, 8h às 18h",
        bairros: ["Centro", "Adrianópolis"],
      })
      // O campo passa a mostrar o que o banco guardou (sem o "centro" repetido).
      await expect(page.getByLabel("Bairros atendidos (opcional)")).toHaveValue(
        "Centro, Adrianópolis",
      )
      await page.reload()
      await expect(page.getByLabel("Horário de atendimento (opcional)")).toHaveValue(
        "Seg a sex, 8h às 18h",
      )
      await capturar(page, `${tema}-06-meu-negocio-atendimento`, testInfo)

      // Catálogo: preço do item existente, preço inválido, e item novo com preço.
      await page.getByRole("button", { name: "Catálogo", exact: true }).click()
      await expect(page.locator(`[data-servico="${SERVICO_A}"]`)).toContainText(
        "Sem preço de referência",
      )
      const preco = page.getByLabel("Preço de Marmita do dia (R$, opcional)")
      await preco.fill("vinte")
      await preco.blur()
      await expect(page.getByRole("alert")).toContainText("Informe o preço em reais")
      expect(patches.filter((p) => "precoCentavos" in p)).toHaveLength(0)
      await preco.fill("25,90")
      await preco.blur()
      await expect(page.getByRole("status")).toContainText("Preço salvo.")
      expect(patches.at(-1)).toEqual({ precoCentavos: 2590 })
      await expect(page.locator(`[data-servico="${SERVICO_A}"]`)).toContainText("R$ 25,90")

      await page.getByLabel("Título do item").fill("Doce sob encomenda")
      await page.getByLabel("Preço de referência em R$ (opcional)").fill("1.200")
      await page.getByRole("button", { name: "Publicar item", exact: true }).click()
      await expect(page.getByText("Serviço publicado.")).toBeVisible()
      expect(patches.at(-1)).toMatchObject({ titulo: "Doce sob encomenda", precoCentavos: 120000 })
      await expect(page.locator(`[data-servico="${SERVICO_B}"]`)).toContainText("R$ 1.200,00")
      await semRolagemHorizontal(page)
      await rolarAoFim(page)
      await capturar(page, `${tema}-07-meu-negocio-catalogo`, testInfo)
    })

    test("preço editado enquanto outra gravação corre entra na fila, não se perde", async ({
      page,
    }) => {
      let servicos = [
        {
          id: SERVICO_A,
          titulo: "Marmita do dia",
          descricao: null as string | null,
          precoCentavos: null as number | null,
        },
      ]
      await page.route(/\/api\/app\/negocio(?:\?|$)/, (rota) =>
        rota.fulfill({
          json: {
            negocio: {
              id: FICHA,
              nome: "Marmitas da Ju",
              categoria: "alimentacao",
              categoriaNome: "Alimentação",
              descricao: "Comida caseira.",
              servicos,
              fotos: [],
              horario: null,
              bairros: [],
            },
            categorias: [{ id: "alimentacao", nome: "Alimentação" }],
            tipoDaConta: "membro",
          },
        }),
      )
      const gravados: (number | null)[] = []
      let liberarPrimeira: () => void = () => {}
      const primeiraSegura = new Promise<void>((resolver) => {
        liberarPrimeira = resolver
      })
      await page.route(new RegExp(`/api/app/negocio/catalogo/${SERVICO_A}$`), async (rota) => {
        const { precoCentavos } = rota.request().postDataJSON() as { precoCentavos: number | null }
        gravados.push(precoCentavos)
        // A primeira gravação fica em andamento até a segunda edição ter saído do campo.
        if (gravados.length === 1) await primeiraSegura
        servicos = servicos.map((item) => ({ ...item, precoCentavos }))
        return rota.fulfill({ json: { servicos } })
      })

      await page.goto("/app/meu-negocio")
      await page.getByRole("button", { name: "Catálogo", exact: true }).click()
      const preco = page.getByLabel("Preço de Marmita do dia (R$, opcional)")
      await preco.fill("25,90")
      await preco.blur()
      await expect.poll(() => gravados.length).toBe(1)
      await preco.fill("30,00")
      await preco.blur()
      // A segunda edição não foi enviada em paralelo nem descartada: espera a vez.
      expect(gravados).toEqual([2590])
      liberarPrimeira()
      await expect.poll(() => gravados).toEqual([2590, 3000])
      await expect(page.locator(`[data-servico="${SERVICO_A}"]`)).toContainText("R$ 30,00")
    })
  })
}
