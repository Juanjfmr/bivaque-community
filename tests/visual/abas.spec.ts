import { expect, type Page, test } from "@playwright/test"

// Fotos das quatro abas, com a cidade vazia e com conteúdo. Dados sintéticos.
// Mudou a tela de propósito? Atualize as referências no mesmo PR:
// docs/operacao/fotos-das-abas.md.

const AGORA = new Date("2026-03-10T14:00:00Z") // 10h em Manaus

const NEGOCIOS = [
  ["Doce Aroma", "alimentacao", "Alimentação"],
  ["Bruno Banho e Tosa", "pets", "Pets"],
  ["Açaí da Ceci", "alimentacao", "Alimentação"],
  ["Educar Reforço", "educacao_e_aulas", "Educação"],
  ["Clima Frio", "assistencia_tecnica", "Assistência técnica"],
].map(([nome, categoria, categoriaNome], i) => ({
  id: `n${i}`,
  nome,
  categoria,
  categoriaNome,
  descricao: null,
  reivindicado: false,
  indicacoes: i === 0 ? 3 : 0,
  salvo: false,
}))

const PERGUNTAS = [
  { id: "p1", titulo: "Condução escolar que passe no São Lázaro de manhã?", respostas: 0 },
  {
    id: "p2",
    titulo: "Quem limpa ar-condicionado no sábado?",
    respostas: 2,
    destaque: {
      trecho: "A Clima Frio veio aqui em casa no sábado de manhã e deixou tudo limpo.",
      negocio: { id: "n4", nome: "Clima Frio", categoria: "assistencia_tecnica", foto: null },
    },
  },
].map((p) => ({ ...p, criadaEm: AGORA.toISOString() }))

function respostas(cheio: boolean): Record<string, unknown> {
  const negocios = cheio ? NEGOCIOS : []
  const perguntas = cheio ? PERGUNTAS : []
  return {
    "/api/app/entry/progress": {
      autenticado: true,
      conta: "c".repeat(32),
      aceite: true,
      progresso: { versao: 3, etapa: "inicio", estado: {} },
    },
    "/api/app/entry/verification": { nivel: 1, status: "verified", membroDaCidade: true },
    "/api/app/inicio": {
      cidade: "Manaus",
      perguntas: perguntas.map((p) => ({
        id: p.id,
        title: p.titulo,
        reply_count: p.respostas,
        created_at: p.criadaEm,
      })),
      eventos: [],
      anuncios: [],
      negocios: negocios.map((n) => ({ id: n.id, display_name: n.nome, category: n.categoria })),
      grupos: [],
      proximo: null,
      lente: "cidade",
      bairro: cheio ? "São Lázaro" : null,
      negocios_total: negocios.length,
      negocios_bairro: cheio
        ? { total: 1, itens: [{ id: "n0", display_name: "Doce Aroma", category: "alimentacao" }] }
        : null,
    },
    "/api/app/inicio/hoje": {
      ofertas: cheio
        ? [
            {
              id: "o1",
              negocio: "n0",
              nome: "Doce Aroma",
              bairro: "São Lázaro",
              texto: "Bolo de pote de chocolate",
              preco: "R$ 12",
              minha: false,
            },
          ]
        : [],
    },
    // Sem ficha, o Criar oferece "Divulgar meu negócio".
    "/api/app/negocio": { negocio: null, categorias: [], tipoDaConta: "membro" },
    "/api/app/negocios": {
      negocios,
      categorias: [
        { id: "alimentacao", nome: "Alimentação" },
        { id: "casa_e_reformas", nome: "Casa e reformas" },
      ],
      cidade: "Manaus",
      proximo: null,
    },
    // Os favoritos da conta: um, para o trilho de salvos do Você.
    "/api/app/negocios?salvos=1": {
      negocios: negocios.slice(0, 1).map((n) => ({ ...n, salvo: true })),
      categorias: [],
      cidade: "Manaus",
      proximo: null,
    },
    // A Comunidade sem perguntas confere se há desapego antes de esconder as abas.
    "/api/app/mercado": { anuncios: [], proximo: null, cidade: "Manaus" },
    "/api/app/mercado/meus": { anuncios: [], proximo: null },
    "/api/app/mercado/salvos": { anuncios: [], proximo: null },
    "/api/app/perguntas": { perguntas, proximo: null, cidade: "Manaus", resolvidas: 0 },
    "/api/app/avisos": { avisos: [], proximo: null, naoLidos: 0, silencio: false },
    "/api/app/perguntas/salvas": { perguntas: [] },
    "/api/app/perguntas/sempre-voltam": {
      perguntas: cheio
        ? [
            {
              id: "p2",
              titulo: "Quem limpa ar-condicionado no sábado?",
              respostas: 2,
              resumo: false,
              negocios: 1,
              negocio: {
                id: "n4",
                nome: "Clima Frio",
                categoria: "assistencia_tecnica",
                foto: null,
              },
            },
          ]
        : [],
    },
    "/api/app/guia/salvos": { entradas: [] },
    "/api/app/voce/avatar": { temFoto: false, url: null },
    "/api/app/voce/bairro": { bairro: cheio ? "São Lázaro" : null, cidadeIbge: "1302603" },
    "/api/app/voce/indicacoes": { indicacoes: [] },
    "/api/app/voce": {
      perfil: {
        nome: "Juliana Melo",
        bio: null,
        cidade: { id: "x", nome: "Manaus", uf: "AM", slug: "manaus" },
        outbound: null,
        localizacao: { cep: null, definida: false },
        distanciaDisponivel: false,
      },
      contagens: { salvos: 0, anuncios: 0, perguntas: 0, grupos: 0 },
      conta: { exclusaoPendente: false },
    },
  }
}

/** Simula a API e devolve o que foi pedido sem resposta simulada. */
async function simularApi(page: Page, cheio: boolean): Promise<string[]> {
  const api = respostas(cheio)
  const faltas: string[] = []
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    (route) => {
      const url = new URL(route.request().url())
      const caminho = url.pathname
      const salvos = url.searchParams.get("salvos") === "1" ? "?salvos=1" : ""
      const corpo = api[`${caminho}${salvos}`]
      if (corpo) return route.fulfill({ json: corpo })
      faltas.push(caminho)
      return route.fulfill({ status: 404, json: {} })
    },
  )
  return faltas
}

const ABAS = [
  ["explorar", ""],
  ["comunidade", "comunidade"],
  ["negocios", "negocios"],
  ["voce", "voce"],
] as const

for (const cidade of ["vazia", "cheia"] as const) {
  for (const [aba, caminho] of ABAS) {
    test(`${aba}, cidade ${cidade}`, async ({ page }) => {
      const faltas = await simularApi(page, cidade === "cheia")
      await page.clock.setFixedTime(AGORA)
      await page.goto(`/app/${caminho}`)
      await page.waitForLoadState("networkidle")
      // A Archivo vem do próprio build; sem ela a foto sairia em fonte reserva.
      expect(
        await page.evaluate(async () => {
          await document.fonts.ready
          return [...document.fonts].some(
            (f) => f.family.includes("Archivo") && f.status === "loaded",
          )
        }),
      ).toBe(true)
      await expect(page).toHaveScreenshot(`${aba}-${cidade}.png`)
      expect(faltas, "chamada de API sem resposta simulada").toEqual([])
    })
  }
}
