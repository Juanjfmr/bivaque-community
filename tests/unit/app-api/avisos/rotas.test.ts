import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { POST as marcarLido } from "web/app/api/app/avisos/lidos/route"
import {
  GET as lerPreferencias,
  PATCH as salvarPreferencias,
} from "web/app/api/app/avisos/preferencias/route"
import { GET as listar } from "web/app/api/app/avisos/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const BASE = "http://localhost:3000/api/app/avisos"
const AVISO = "50000000-0000-4000-8000-000000000001"
const USER = "20000000-0000-4000-8000-000000000001"
const OUTRA_PESSOA = "20000000-0000-4000-8000-000000000002"
const DATA = "2026-11-01T12:00:00.000Z"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}

const linha = {
  id: AVISO,
  type: "comment",
  action: "created",
  target_type: "post",
  target_id: "90000000-0000-4000-8000-000000000001",
  actor_user_id: OUTRA_PESSOA,
  read_at: null as string | null,
  created_at: DATA,
}

const preferenciaGravada = {
  comments: true,
  events: false,
  productNews: false,
  indications: true,
  messages: true,
}

// A linha como o banco devolve: nomes de coluna.
const preferenciaLida = {
  comments: true,
  events: false,
  product_news: false,
  indications: true,
  messages: true,
  city_digest_frequency: "weekly",
}

const canaisGravados = [
  { notification_type: "comments", channel: "in_app", enabled: true },
  { notification_type: "comments", channel: "email", enabled: false },
]

type Options = {
  bairro?: string
  bloqueios?: { blocker_user_id: string; blocked_user_id: string }[]
  avisos?: (typeof linha)[]
  perfis?: { user_id: string; display_name: string }[]
  naoLidos?: number
  atualizados?: { id: string }[]
  preferencia?: typeof preferenciaLida | null
  matriz?: { notification_type: string; channel: string; enabled: boolean }[]
  denuncias?: { id: string; target_type: string; target_id: string }[]
  // Conteúdo que a tela do app lê: a consulta de visibilidade aplica `id in` e
  // `is_deleted = false` sobre estas linhas, como o banco faria. Listing não
  // tem coluna própria na consulta: a RLS decide e o stub só devolve o que está aqui.
  conteudos?: Partial<
    Record<
      TabelaDeConteudo,
      {
        id: string
        title?: string
        display_name?: string
        price_cents?: number
        is_deleted?: boolean
      }[]
    >
  >
  errorTable?: string
  silencio?: boolean | "erro"
  erroNaEscrita?: { code?: string; message: string }
}

type TabelaDeConteudo =
  | "posts"
  | "groups"
  | "recommendation_requests"
  | "listings"
  | "provider_profiles"
const TABELAS_DE_CONTEUDO: readonly string[] = [
  "posts",
  "groups",
  "recommendation_requests",
  "listings",
  "provider_profiles",
]

type Filtro = { coluna: string; valor: unknown }

function confere(linha: { id: string; is_deleted?: boolean }, { coluna, valor }: Filtro): boolean {
  if (coluna === "id") return Array.isArray(valor) && valor.includes(linha.id)
  if (coluna === "is_deleted") return linha.is_deleted === valor
  return true
}

type Chamada = {
  table: string
  op: "select" | "update" | "upsert"
  coluna?: string
  valor?: unknown
  corpo?: unknown
}

function mockClient(options: Options = {}) {
  const chamadas: Chamada[] = []

  const from = vi.fn((table: string) => {
    let operacao: Chamada["op"] = "select"
    let contar = false
    const filtros: Filtro[] = []
    const resposta = () => {
      if (options.errorTable === table) {
        return { data: null, count: null, error: { code: "XX000", message: "boom" } }
      }
      if (options.erroNaEscrita !== undefined && operacao !== "select") {
        return { data: null, count: null, error: options.erroNaEscrita }
      }
      if (TABELAS_DE_CONTEUDO.includes(table) && operacao === "select") {
        const linhas = options.conteudos?.[table as TabelaDeConteudo] ?? []
        const visiveis = linhas
          .filter((linha) => filtros.every((filtro) => confere(linha, filtro)))
          .map(({ is_deleted: _, ...linha }) => linha)
        return { data: visiveis, count: null, error: null }
      }
      if (table === "dm_blocks") return { data: options.bloqueios ?? [], count: null, error: null }
      if (table === "profiles") {
        const ids = filtros.find((filtro) => filtro.coluna === "user_id")?.valor
        const todos = options.perfis ?? []
        return {
          data: Array.isArray(ids) ? todos.filter((perfil) => ids.includes(perfil.user_id)) : todos,
          count: null,
          error: null,
        }
      }
      if (table === "notifications") {
        if (operacao === "select") {
          return contar
            ? { data: null, count: options.naoLidos ?? 0, error: null }
            : { data: options.avisos ?? [], count: null, error: null }
        }
        return { data: options.atualizados ?? [{ id: AVISO }], count: null, error: null }
      }
      if (table === "reports") {
        return { data: options.denuncias ?? null, count: null, error: null }
      }
      if (table === "notification_preferences") {
        if (operacao === "upsert") return { data: null, count: null, error: null }
        return { data: options.preferencia ?? null, count: null, error: null }
      }
      if (table === "notification_channel_preferences") {
        if (operacao === "upsert") return { data: null, count: null, error: null }
        return { data: options.matriz ?? [], count: null, error: null }
      }
      return { data: null, count: null, error: null }
    }

    const query: Record<string, unknown> = {}
    query["select"] = (_campos: string, args?: { count?: string; head?: boolean }) => {
      contar = args?.count === "exact" && args.head === true
      return query
    }
    query["eq"] = (coluna: string, valor: unknown) => {
      chamadas.push({ table, op: operacao, coluna, valor })
      filtros.push({ coluna, valor })
      return query
    }
    query["is"] = (coluna: string, valor: unknown) => {
      chamadas.push({ table, op: operacao, coluna, valor })
      return query
    }
    query["in"] = (coluna: string, valores: unknown[]) => {
      chamadas.push({ table, op: operacao, coluna, valor: valores })
      filtros.push({ coluna, valor: valores })
      return query
    }
    query["or"] = (valor: string) => {
      chamadas.push({ table, op: operacao, coluna: "or", valor })
      return query
    }
    query["order"] = () => query
    query["range"] = () => query
    query["limit"] = () => query
    query["update"] = (corpo: unknown) => {
      operacao = "update"
      chamadas.push({ table, op: "update", corpo })
      return query
    }
    query["upsert"] = (corpo: unknown) => {
      operacao = "upsert"
      chamadas.push({ table, op: "upsert", corpo })
      return query
    }
    query["maybeSingle"] = async () => resposta()
    query["single"] = async () => resposta()
    // O builder do PostgREST é awaitable; o stub reproduz esse contrato.
    // biome-ignore lint/suspicious/noThenProperty: reproduz o builder fluente do PostgREST
    Object.defineProperty(query, "then", {
      value: (resolve: (value: unknown) => unknown) => Promise.resolve(resolve(resposta())),
    })
    return query
  })

  const rpc = vi.fn(async (nome: string) =>
    nome === "get_profile_neighborhood"
      ? { data: options.bairro ?? null, error: null }
      : options.silencio === "erro"
        ? { data: null, error: { code: "XX000", message: "boom" } }
        : { data: options.silencio ?? false, error: null },
  )
  return { client: { from, rpc } as never, from, rpc, chamadas }
}

function req(method: string, url = BASE, body?: string, requestHeaders = headers) {
  return new NextRequest(url, {
    method,
    headers: requestHeaders,
    ...(body === undefined ? {} : { body }),
  })
}

function autenticar(mock: ReturnType<typeof mockClient>) {
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: USER, email: "pessoa@example.invalid", appMetadata: {} },
    cliente: mock.client,
    cabecalhos: {},
  } as never)
}

async function json(response: Response) {
  return response.json() as Promise<Record<string, unknown>>
}

function filtroDe(chamadas: Chamada[], coluna: string, valor: unknown): boolean {
  return chamadas.some((chamada) => chamada.coluna === coluna && chamada.valor === valor)
}

describe("rotas de avisos do app", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
  })

  it.each([
    ["GET lista", () => listar(req("GET"))],
    ["POST lidos", () => marcarLido(req("POST", `${BASE}/lidos`, '{"todos":true}'))],
    ["GET preferências", () => lerPreferencias(req("GET", `${BASE}/preferencias`))],
    [
      "PATCH preferências",
      () =>
        salvarPreferencias(
          req("PATCH", `${BASE}/preferencias`, JSON.stringify(preferenciaGravada)),
        ),
    ],
  ])("%s recusa ausência de sessão", async (_rotulo, invocar) => {
    expect((await invocar()).status).toBe(401)
  })

  describe("porta do app (CSRF)", () => {
    it("recusa origem fora da lista ao marcar lido", async () => {
      const mock = mockClient()
      autenticar(mock)
      const resposta = await marcarLido(
        req("POST", `${BASE}/lidos`, JSON.stringify({ id: AVISO }), {
          ...headers,
          origin: "https://fora.example",
        }),
      )
      expect(resposta.status).toBe(403)
      expect(mock.chamadas.some((chamada) => chamada.op === "update")).toBe(false)
    })

    it("recusa escrita por cookie sem o cabeçalho do app", async () => {
      const mock = mockClient()
      autenticar(mock)
      const semCabecalho = { origin: "http://localhost:3000", "content-type": "application/json" }
      const resposta = await salvarPreferencias(
        req("PATCH", `${BASE}/preferencias`, JSON.stringify(preferenciaGravada), semCabecalho),
      )
      expect(resposta.status).toBe(403)
      expect(mock.chamadas.some((chamada) => chamada.op === "upsert")).toBe(false)
    })
  })

  describe("lista", () => {
    it("aplica os dois sentidos do bloqueio à lista e à contagem", async () => {
      const mock = mockClient({
        bloqueios: [
          { blocker_user_id: USER, blocked_user_id: OUTRA_PESSOA },
          { blocker_user_id: OUTRA_PESSOA, blocked_user_id: USER },
        ],
      })
      autenticar(mock)
      expect((await listar(req("GET"))).status).toBe(200)
      const filtros = mock.chamadas.filter((c) => c.table === "notifications" && c.coluna === "or")
      expect(filtros).toHaveLength(2)
      expect(
        filtros.every(
          (c) => c.valor === `actor_user_id.is.null,actor_user_id.not.in.(${OUTRA_PESSOA})`,
        ),
      ).toBe(true)
    })

    it("recusa a leitura se a consulta de bloqueios falhar", async () => {
      const mock = mockClient({ errorTable: "dm_blocks" })
      autenticar(mock)
      expect((await listar(req("GET"))).status).toBe(503)
      expect(mock.from).not.toHaveBeenCalledWith("notifications")
    })

    it("diz se a pessoa está no horário de silêncio, sem mexer na contagem", async () => {
      const mock = mockClient({ silencio: true, naoLidos: 3 })
      autenticar(mock)
      expect(await json(await listar(req("GET")))).toMatchObject({ silencio: true, naoLidos: 3 })
      // Só a própria sessão: a pergunta não leva pessoa nenhuma.
      expect(mock.rpc).toHaveBeenCalledWith("my_quiet_hours_now")
    })

    it("falha ao ler o silêncio não derruba a caixa", async () => {
      autenticar(mockClient({ silencio: "erro", naoLidos: 3 }))
      const resposta = await listar(req("GET"))
      expect(resposta.status).toBe(200)
      expect(await json(resposta)).toMatchObject({ silencio: false, naoLidos: 3 })
    })

    it("valida os parâmetros antes de consultar o banco", async () => {
      const mock = mockClient()
      autenticar(mock)
      for (const busca of ["?filtro=tudo", "?limite=51", "?limite=0", "?depois=-1", "?depois=x"]) {
        expect((await listar(req("GET", `${BASE}${busca}`))).status).toBe(400)
      }
      expect(mock.from).not.toHaveBeenCalled()
    })

    it("devolve o aviso do próprio membro com nome do ator, texto e destino no app", async () => {
      const mock = mockClient({
        avisos: [linha],
        perfis: [{ user_id: OUTRA_PESSOA, display_name: "Ana" }],
        naoLidos: 1,
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      expect(corpo["avisos"]).toEqual([
        {
          id: AVISO,
          tipo: "comment",
          texto: "Ana comentou na sua publicação",
          assunto: null,
          destino: `/app/publicacao/${linha.target_id}`,
          lida: false,
          criadaEm: DATA,
          grupo: `comment|created|post|${linha.target_id}`,
          total: 1,
        },
      ])
      expect(corpo["naoLidos"]).toBe(1)
      expect(corpo["proximo"]).toBeNull()
      // Nenhum campo além do texto nomeia o ator.
      expect(JSON.stringify(corpo)).not.toContain(OUTRA_PESSOA)
    })

    it("o aviso de pergunta leva o título; apagada, resumo do dia ou falha ficam sem ele", async () => {
      const pergunta = "90000000-0000-4000-8000-000000000071"
      const avisos = [
        {
          ...linha,
          type: "recommendation_reply",
          action: "replied",
          target_type: "recommendation_request",
          target_id: pergunta,
        },
        {
          ...linha,
          id: "50000000-0000-4000-8000-000000000072",
          type: "recommendation_request",
          action: "digest",
          target_type: "recommendation_request",
          target_id: pergunta,
        },
      ]
      const ler = async (opcoes: Options) => {
        autenticar(mockClient({ avisos, ...opcoes }))
        const resposta = await listar(req("GET"))
        expect(resposta.status).toBe(200)
        return ((await json(resposta))["avisos"] as { assunto: string | null }[]).map(
          (aviso) => aviso.assunto,
        )
      }
      const lida = { id: pergunta, title: "Quem faz frete?", is_deleted: false }
      expect(await ler({ conteudos: { recommendation_requests: [lida] } })).toEqual([
        "Quem faz frete?",
        null,
      ])
      expect(
        await ler({ conteudos: { recommendation_requests: [{ ...lida, is_deleted: true }] } }),
      ).toEqual([null, null])
      expect(await ler({ errorTable: "recommendation_requests" })).toEqual([null, null])
    })

    it("lembrete diz o negócio, o anúncio e o passo; sem leitura, a frase fica sem nome", async () => {
      const lembrete = (n: number, action: string, target_type: string, target_id: string) => ({
        ...linha,
        id: `50000000-0000-4000-8000-00000000008${n}`,
        type: "reminder",
        action,
        target_type,
        target_id,
        actor_user_id: null as never,
      })
      const NEGOCIO = "90000000-0000-4000-8000-000000000081"
      const ANUNCIO = "90000000-0000-4000-8000-000000000082"
      const avisos = [
        lembrete(1, "provider_call", "provider", NEGOCIO),
        lembrete(2, "listing_check", "listing", ANUNCIO),
        lembrete(3, "moving_step_g1b", "moving_plan", USER),
      ]
      const ler = async (opcoes: Options) => {
        autenticar(mockClient({ avisos, ...opcoes }))
        const lidos = (await json(await listar(req("GET"))))["avisos"] as Record<string, unknown>[]
        return lidos.map(({ texto, assunto, destino }) => [texto, assunto, destino])
      }
      expect(
        await ler({
          conteudos: {
            provider_profiles: [{ id: NEGOCIO, display_name: "Clima Frio", is_deleted: false }],
            listings: [{ id: ANUNCIO, title: "Berço branco", price_cents: 0 }],
          },
        }),
      ).toEqual([
        [
          "Deu certo com Clima Frio?",
          "Sua resposta ajuda a próxima família.",
          `/app/negocio/${NEGOCIO}`,
        ],
        [
          "Já doou?",
          "“Berço branco” continua na lista. Diga se ainda está disponível.",
          `/app/anuncio/${ANUNCIO}`,
        ],
        ["Limpar o ar-condicionado", "Minha Mudança. É o passo desta semana.", "/app/mudanca"],
      ])
      expect((await ler({ errorTable: "provider_profiles" })).slice(0, 2)).toEqual([
        [
          "Deu certo com o negócio que você chamou?",
          "Sua resposta ajuda a próxima família.",
          `/app/negocio/${NEGOCIO}`,
        ],
        [
          "Já vendeu?",
          "Seu anúncio continua na lista. Diga se ainda está disponível.",
          `/app/anuncio/${ANUNCIO}`,
        ],
      ])
    })

    it("o que você procura diz título, preço e bairro, nunca quem anuncia; vendido, só a frase", async () => {
      const ANUNCIO = "90000000-0000-4000-8000-000000000083"
      const avisos = [{ ...linha, type: "wanted_item", target_type: "listing", target_id: ANUNCIO }]
      const perfis = [{ user_id: OUTRA_PESSOA, display_name: "Ana" }]
      const ler = async (neighborhood: string | null | undefined, bairro?: string) => {
        const listings =
          neighborhood === undefined
            ? []
            : [{ id: ANUNCIO, title: "Berço branco", price_cents: 15000, neighborhood }]
        autenticar(
          mockClient({
            avisos,
            perfis,
            conteudos: { listings },
            ...(bairro === undefined ? {} : { bairro }),
          }),
        )
        const lido = ((await json(await listar(req("GET"))))["avisos"] as unknown[])[0]
        expect(JSON.stringify(lido)).not.toContain("Ana")
        return lido
      }
      const semBairro = "Berço branco, R$\u00a0150"
      expect(await ler("Flores")).toMatchObject({
        texto: "Apareceu o que você procura",
        assunto: `${semBairro}, Flores`,
        destino: `/app/anuncio/${ANUNCIO}`,
      })
      expect(await ler(null)).toMatchObject({ assunto: semBairro })
      expect(await ler(undefined)).toMatchObject({
        texto: "Apareceu o que você procura",
        assunto: null,
      })
      // Vila: quem não mora nela, ou não disse onde mora, nunca lê o nome.
      for (const vila of [
        "Vila Ajuricaba",
        "VILA  MILITAR",
        "PNR do Sul",
        "PNRs do CMA",
        "Vl. Naval",
        "Vilamilitar",
      ]) {
        expect(await ler(vila)).toMatchObject({ assunto: semBairro })
        expect(await ler(vila, "Flores")).toMatchObject({ assunto: semBairro })
      }
      expect(await ler("Vila Ajuricaba", "vila ajuricaba")).toMatchObject({
        assunto: `${semBairro}, Vila Ajuricaba`,
      })
      expect(await ler("Vila Ajuricaba", "Vila Militar")).toMatchObject({ assunto: semBairro })
    })

    it("o lembrete do anúncio diz como ele está agora: terminou ou voltou para a lista", async () => {
      const ANUNCIO = "90000000-0000-4000-8000-000000000084"
      const ler = async (action: string, listings: Record<string, unknown>[]) => {
        const aviso = {
          ...linha,
          type: "reminder",
          action,
          target_type: "listing",
          target_id: ANUNCIO,
          actor_user_id: null as never,
        }
        autenticar(mockClient({ avisos: [aviso], conteudos: { listings: listings as never } }))
        const [lido] = (await json(await listar(req("GET"))))["avisos"] as Record<string, unknown>[]
        return [lido?.["texto"], lido?.["assunto"]]
      }
      const anuncio = (available_until: string) => ({
        id: ANUNCIO,
        title: "Berço branco",
        price_cents: 15000,
        kind: "item",
        created_at: "2020-01-01T12:00:00Z",
        available_until,
        moving_month: null,
      })
      const terminou = ["Já vendeu?", "O prazo de “Berço branco” terminou e ele saiu da lista."]
      const continua = [
        "Já vendeu?",
        "“Berço branco” continua na lista. Diga se ainda está disponível.",
      ]
      expect(await ler("listing_expired", [anuncio("2020-01-31")])).toEqual(terminou)
      expect(await ler("listing_check", [anuncio("2020-01-31")])).toEqual(terminou)
      expect(await ler("listing_expired", [anuncio("2999-01-31")])).toEqual(continua)
      expect(await ler("listing_expired", [])).toEqual([
        "Já vendeu?",
        "O prazo do seu anúncio terminou e ele saiu da lista.",
      ])
    })

    it("ator nulo ou perfil ilegível vira Alguém na frente da frase", async () => {
      const mockSemAtor = mockClient({
        avisos: [{ ...linha, actor_user_id: null }],
      })
      autenticar(mockSemAtor)
      const semAtor = await json(await listar(req("GET")))
      expect((semAtor["avisos"] as { texto: string }[])[0]?.texto).toBe(
        "Alguém comentou na sua publicação",
      )

      // O perfil do ator não veio na leitura (apagado ou fora do alcance da RLS).
      const mockSemPerfil = mockClient({
        avisos: [linha],
        perfis: [{ user_id: USER, display_name: "Outra pessoa" }],
      })
      autenticar(mockSemPerfil)
      const semPerfil = await json(await listar(req("GET")))
      expect((semPerfil["avisos"] as { texto: string }[])[0]?.texto).toBe(
        "Alguém comentou na sua publicação",
      )
    })

    it("erro na leitura do nome devolve 200 com Alguém, sem eco do banco", async () => {
      const mock = mockClient({
        avisos: [linha],
        perfis: [{ user_id: OUTRA_PESSOA, display_name: "Ana" }],
        errorTable: "profiles",
      })
      autenticar(mock)
      const resposta = await listar(req("GET"))
      expect(resposta.status).toBe(200)
      const texto = await resposta.text()
      expect(texto).not.toContain("boom")
      expect(texto).not.toContain("Ana")
      const corpo = JSON.parse(texto) as { avisos: { texto: string }[] }
      expect(corpo.avisos[0]?.texto).toBe("Alguém comentou na sua publicação")
    })

    it("grupo com atores diferentes usa o nome do aviso mais recente", async () => {
      const maisNovaDeAna = {
        ...linha,
        id: "50000000-0000-4000-8000-000000000021",
        created_at: "2026-11-02T12:00:00.000Z",
      }
      const antigaDeBia = {
        ...linha,
        id: "50000000-0000-4000-8000-000000000022",
        actor_user_id: "20000000-0000-4000-8000-000000000003",
        created_at: "2026-11-01T12:00:00.000Z",
      }
      const mock = mockClient({
        avisos: [maisNovaDeAna, antigaDeBia],
        perfis: [
          { user_id: OUTRA_PESSOA, display_name: "Ana" },
          { user_id: antigaDeBia.actor_user_id, display_name: "Bia" },
        ],
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      expect((corpo["avisos"] as { texto: string; total: number }[])[0]).toMatchObject({
        texto: "Ana comentou na sua publicação",
        total: 2,
      })
      expect(JSON.stringify(corpo)).not.toContain("Bia")
    })

    it("relatório, admissão e pedido de serviço nunca mostram nome mesmo com ator preenchido", async () => {
      const comAtor = { ...linha, actor_user_id: OUTRA_PESSOA }
      const avisos = [
        {
          ...comAtor,
          id: "50000000-0000-4000-8000-000000000031",
          type: "report_resolved",
          target_type: "report",
        },
        {
          ...comAtor,
          id: "50000000-0000-4000-8000-000000000032",
          type: "admission_rejected",
          target_type: "user",
        },
        {
          ...comAtor,
          id: "50000000-0000-4000-8000-000000000033",
          type: "service_request",
          action: "cancelled",
          target_type: "service_request",
        },
      ]
      const mock = mockClient({
        avisos,
        perfis: [{ user_id: OUTRA_PESSOA, display_name: "Ana" }],
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      const textos = (corpo["avisos"] as { texto: string }[]).map((aviso) => aviso.texto)
      expect(textos).toEqual([
        "Sua denúncia foi analisada",
        "Sua participação não foi liberada",
        "O pedido em que você estava foi encerrado",
      ])
      expect(JSON.stringify(corpo)).not.toContain("Ana")
      expect(JSON.stringify(corpo)).not.toContain(OUTRA_PESSOA)
    })

    it("Agrupa avisos do mesmo tipo e alvo: uma linha, contagem e o mais recente", async () => {
      const maisNova = {
        ...linha,
        id: "50000000-0000-4000-8000-000000000002",
        created_at: "2026-11-02T12:00:00.000Z",
      }
      const outroAlvo = {
        ...linha,
        id: "50000000-0000-4000-8000-000000000003",
        type: "group_post",
        target_type: "group",
      }
      const mock = mockClient({ avisos: [maisNova, linha, outroAlvo], naoLidos: 3 })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      const avisos = corpo["avisos"] as Record<string, unknown>[]
      expect(avisos).toHaveLength(2)
      expect(avisos[0]).toMatchObject({
        id: maisNova.id,
        criadaEm: maisNova.created_at,
        total: 2,
        lida: false,
        grupo: `comment|created|post|${linha.target_id}`,
      })
      expect(avisos[1]).toMatchObject({ id: outroAlvo.id, total: 1 })
      // A contagem de não lidos continua sendo a dos avisos, não a das linhas.
      expect(corpo["naoLidos"]).toBe(3)
    })

    it("o grupo só aparece lido quando todos os membros estão lidos", async () => {
      const lidaMaisNova = { ...linha, read_at: DATA }
      const lida = mockClient({ avisos: [lidaMaisNova, { ...linha, read_at: DATA }] })
      autenticar(lida)
      const corpoLido = await json(await listar(req("GET")))
      expect((corpoLido["avisos"] as { total: number; lida: boolean }[])[0]).toMatchObject({
        total: 2,
        lida: true,
      })

      // A mais nova lida, a antiga pendente: o grupo continua não lido.
      const antiga = mockClient({
        avisos: [
          { ...linha, read_at: DATA },
          { ...linha, id: "50000000-0000-4000-8000-000000000009" },
        ],
      })
      autenticar(antiga)
      const corpoAberto = await json(await listar(req("GET")))
      expect((corpoAberto["avisos"] as { total: number; lida: boolean }[])[0]).toMatchObject({
        total: 2,
        lida: false,
      })
    })

    it("a pessoa vem da sessão; user_id na query não muda o recorte", async () => {
      const mock = mockClient({ avisos: [] })
      autenticar(mock)
      await listar(req("GET", `${BASE}?user_id=${OUTRA_PESSOA}&recipient_user_id=${OUTRA_PESSOA}`))
      expect(filtroDe(mock.chamadas, "recipient_user_id", USER)).toBe(true)
      expect(filtroDe(mock.chamadas, "recipient_user_id", OUTRA_PESSOA)).toBe(false)
    })

    it("o filtro de não lidas restringe a consulta, a contagem é sempre da pessoa", async () => {
      const mock = mockClient({ avisos: [], naoLidos: 4 })
      autenticar(mock)
      const corpo = await json(await listar(req("GET", `${BASE}?filtro=nao-lidas`)))
      expect(filtroDe(mock.chamadas, "read_at", null)).toBe(true)
      expect(corpo["naoLidos"]).toBe(4)
    })

    it("só pagina quando a página veio cheia", async () => {
      const cheia = mockClient({ avisos: Array.from({ length: 20 }, () => linha) })
      autenticar(cheia)
      expect((await json(await listar(req("GET"))))["proximo"]).toBe("20")

      const curta = mockClient({ avisos: [linha] })
      autenticar(curta)
      expect((await json(await listar(req("GET"))))["proximo"]).toBeNull()
    })

    it("tipo sem jornada no app cai na tela segura, nunca em 404", async () => {
      const mock = mockClient({
        avisos: [{ ...linha, type: "report_resolved", target_type: "report" }],
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      expect((corpo["avisos"] as { destino: string }[])[0]?.destino).toBe("/app/voce")
    })

    it("resposta do suporte abre a Ajuda dentro de Você", async () => {
      const mock = mockClient({
        avisos: [
          {
            ...linha,
            type: "support_answered",
            action: "answered",
            target_type: "support_ticket",
          },
        ],
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      expect((corpo["avisos"] as { destino: string }[])[0]?.destino).toBe("/app/voce?opcao=ajuda")
    })

    const DENUNCIA = "60000000-0000-4000-8000-000000000002"
    const CONTEUDO = "60000000-0000-4000-8000-000000000001"
    const avisoDeDenuncia = {
      ...linha,
      type: "report_resolved",
      action: "resolved",
      target_type: "report",
      target_id: DENUNCIA,
    }

    it("denúncia analisada abre o conteúdo denunciado quando o alvo ainda é visível", async () => {
      const mock = mockClient({
        avisos: [avisoDeDenuncia],
        denuncias: [{ id: DENUNCIA, target_type: "post", target_id: CONTEUDO }],
        conteudos: { posts: [{ id: CONTEUDO, is_deleted: false }] },
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      expect((corpo["avisos"] as { destino: string; texto: string }[])[0]).toMatchObject({
        destino: `/app/publicacao/${CONTEUDO}`,
        texto: "Sua denúncia foi analisada",
      })
      // A consulta de apoio é pela linha do report do próprio destinatário.
      expect(mock.chamadas).toContainEqual(
        expect.objectContaining({ table: "reports", coluna: "id", valor: [DENUNCIA] }),
      )
      // E o alvo é conferido com o filtro da tela que o abre: post não apagado.
      expect(mock.chamadas).toContainEqual(
        expect.objectContaining({ table: "posts", coluna: "is_deleted", valor: false }),
      )
    })

    it("denúncia analisada abre o grupo denunciado quando o grupo ainda é visível", async () => {
      const mock = mockClient({
        avisos: [avisoDeDenuncia],
        denuncias: [{ id: DENUNCIA, target_type: "group", target_id: CONTEUDO }],
        conteudos: { groups: [{ id: CONTEUDO, is_deleted: false }] },
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      expect((corpo["avisos"] as { destino: string }[])[0]?.destino).toBe(`/app/grupo/${CONTEUDO}`)
    })

    it("denúncia analisada cujo post foi apagado cai na tela segura, mesmo com o report lido", async () => {
      const mock = mockClient({
        avisos: [avisoDeDenuncia],
        denuncias: [{ id: DENUNCIA, target_type: "post", target_id: CONTEUDO }],
        conteudos: { posts: [{ id: CONTEUDO, is_deleted: true }] },
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      expect((corpo["avisos"] as { destino: string; texto: string }[])[0]).toMatchObject({
        destino: "/app/voce",
        texto: "Sua denúncia foi analisada",
      })
    })

    it("denúncia analisada cujo grupo foi apagado cai na tela segura", async () => {
      const mock = mockClient({
        avisos: [avisoDeDenuncia],
        denuncias: [{ id: DENUNCIA, target_type: "group", target_id: CONTEUDO }],
        conteudos: { groups: [{ id: CONTEUDO, is_deleted: true }] },
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      expect((corpo["avisos"] as { destino: string }[])[0]?.destino).toBe("/app/voce")
    })

    it("denúncia de anúncio ainda visível abre o anúncio", async () => {
      const mock = mockClient({
        avisos: [avisoDeDenuncia],
        denuncias: [{ id: DENUNCIA, target_type: "listing", target_id: CONTEUDO }],
        conteudos: { listings: [{ id: CONTEUDO }] },
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      expect((corpo["avisos"] as { destino: string }[])[0]?.destino).toBe(
        `/app/anuncio/${CONTEUDO}`,
      )
      // Listing é conferido pela leitura que a própria tela usa (RLS), sem coluna local.
      expect(mock.chamadas).toContainEqual(
        expect.objectContaining({ table: "listings", coluna: "id", valor: [CONTEUDO] }),
      )
    })

    it("denúncia de anúncio ocultado ou sem leitura cai na tela segura", async () => {
      const ocultado = mockClient({
        avisos: [avisoDeDenuncia],
        denuncias: [{ id: DENUNCIA, target_type: "listing", target_id: CONTEUDO }],
        conteudos: { listings: [] },
      })
      autenticar(ocultado)
      const corpoOculto = await json(await listar(req("GET")))
      expect((corpoOculto["avisos"] as { destino: string }[])[0]?.destino).toBe("/app/voce")

      const comFalha = mockClient({
        avisos: [avisoDeDenuncia],
        denuncias: [{ id: DENUNCIA, target_type: "listing", target_id: CONTEUDO }],
        conteudos: { listings: [{ id: CONTEUDO }] },
        errorTable: "listings",
      })
      autenticar(comFalha)
      const resposta = await listar(req("GET"))
      expect(resposta.status).toBe(200)
      const corpoFalha = await json(resposta)
      expect((corpoFalha["avisos"] as { destino: string }[])[0]?.destino).toBe("/app/voce")
      expect(JSON.stringify(corpoFalha)).not.toContain("boom")
    })

    it("denúncia de comentário ou mensagem cai na tela segura sem consultar o alvo", async () => {
      const mock = mockClient({
        avisos: [avisoDeDenuncia],
        denuncias: [{ id: DENUNCIA, target_type: "comment", target_id: CONTEUDO }],
        conteudos: { posts: [{ id: CONTEUDO, is_deleted: false }] },
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      expect((corpo["avisos"] as { destino: string }[])[0]?.destino).toBe("/app/voce")
      // O app não endereça comentário: nenhuma consulta de visibilidade para ele.
      expect(mock.chamadas.some((chamada) => chamada.table === "comments")).toBe(false)
      expect(mock.chamadas.some((chamada) => chamada.table === "posts")).toBe(false)
    })

    it("falha na consulta de visibilidade degrada para a tela segura, sem eco do banco", async () => {
      const mock = mockClient({
        avisos: [avisoDeDenuncia],
        denuncias: [{ id: DENUNCIA, target_type: "post", target_id: CONTEUDO }],
        conteudos: { posts: [{ id: CONTEUDO, is_deleted: false }] },
        errorTable: "posts",
      })
      autenticar(mock)
      const resposta = await listar(req("GET"))
      expect(resposta.status).toBe(200)
      const corpo = await json(resposta)
      expect(corpo["avisos"]).toHaveLength(1)
      expect((corpo["avisos"] as { destino: string }[])[0]?.destino).toBe("/app/voce")
      expect(JSON.stringify(corpo)).not.toContain("boom")
    })

    it("denúncia sem alvo legível cai na tela segura; falha na leitura de apoio também", async () => {
      const semAlvo = {
        ...linha,
        type: "report_resolved",
        action: "resolved",
        target_type: "report",
        target_id: "60000000-0000-4000-8000-000000000003",
      }
      const vazio = mockClient({ avisos: [semAlvo], denuncias: [] })
      autenticar(vazio)
      const corpoVazio = await json(await listar(req("GET")))
      expect((corpoVazio["avisos"] as { destino: string }[])[0]?.destino).toBe("/app/voce")

      const comFalha = mockClient({ avisos: [semAlvo], errorTable: "reports" })
      autenticar(comFalha)
      const resposta = await listar(req("GET"))
      expect(resposta.status).toBe(200)
      const corpoFalha = await json(resposta)
      expect((corpoFalha["avisos"] as { destino: string }[])[0]?.destino).toBe("/app/voce")
      expect(JSON.stringify(corpoFalha)).not.toContain("boom")
    })

    it("convite de família aceito abre Você; entrada recusada abre a situação da entrada", async () => {
      const mock = mockClient({
        avisos: [
          {
            ...linha,
            id: "50000000-0000-4000-8000-000000000011",
            type: "invitation_accepted",
            action: "accepted",
            target_type: "family_invitation",
          },
          {
            ...linha,
            id: "50000000-0000-4000-8000-000000000012",
            type: "admission_rejected",
            action: "rejected",
            target_type: "user",
          },
        ],
      })
      autenticar(mock)
      const corpo = await json(await listar(req("GET")))
      const avisos = corpo["avisos"] as { tipo: string; destino: string; texto: string }[]
      expect(avisos[0]).toMatchObject({
        tipo: "invitation_accepted",
        destino: "/app/voce",
        texto: "Alguém aceitou seu convite de família",
      })
      expect(avisos[1]).toMatchObject({
        tipo: "admission_rejected",
        destino: "/app/entrar/analise",
        texto: "Sua participação não foi liberada",
      })
      // Sem denúncia na página, a consulta de apoio nem acontece.
      expect(mock.chamadas.some((chamada) => chamada.table === "reports")).toBe(false)
    })

    it("falha de leitura vira 503, nunca lista vazia", async () => {
      const mock = mockClient({ errorTable: "notifications" })
      autenticar(mock)
      const resposta = await listar(req("GET"))
      expect(resposta.status).toBe(503)
      const corpo = await json(resposta)
      expect(corpo).toEqual({ erro: "leitura-indisponivel" })
      expect(JSON.stringify(corpo)).not.toContain("boom")
    })
  })

  describe("marcar lido", () => {
    it("marca um aviso do próprio membro", async () => {
      const mock = mockClient({ atualizados: [{ id: AVISO }] })
      autenticar(mock)
      const resposta = await marcarLido(req("POST", `${BASE}/lidos`, JSON.stringify({ id: AVISO })))
      expect(resposta.status).toBe(200)
      expect(await json(resposta)).toEqual({ atualizados: 1 })
      expect(filtroDe(mock.chamadas, "recipient_user_id", USER)).toBe(true)
      expect(filtroDe(mock.chamadas, "id", AVISO)).toBe(true)
    })

    it("marca todos os não lidos da sessão quando não há id", async () => {
      const mock = mockClient({ atualizados: [{ id: "a" }, { id: "b" }] })
      autenticar(mock)
      const resposta = await marcarLido(
        req("POST", `${BASE}/lidos`, JSON.stringify({ todos: true })),
      )
      expect(await json(resposta)).toEqual({ atualizados: 2 })
      expect(filtroDe(mock.chamadas, "recipient_user_id", USER)).toBe(true)
      expect(mock.chamadas.some((chamada) => chamada.coluna === "id")).toBe(false)
    })

    it("marca o grupo inteiro pela chave opaca, com todos os filtros do grupo", async () => {
      const mock = mockClient({ atualizados: [{ id: "a" }, { id: "b" }, { id: "c" }] })
      autenticar(mock)
      const resposta = await marcarLido(
        req(
          "POST",
          `${BASE}/lidos`,
          JSON.stringify({ grupo: `comment|created|post|${linha.target_id}` }),
        ),
      )
      expect(resposta.status).toBe(200)
      expect(await json(resposta)).toEqual({ atualizados: 3 })
      expect(filtroDe(mock.chamadas, "recipient_user_id", USER)).toBe(true)
      expect(filtroDe(mock.chamadas, "read_at", null)).toBe(true)
      expect(filtroDe(mock.chamadas, "type", "comment")).toBe(true)
      expect(filtroDe(mock.chamadas, "action", "created")).toBe(true)
      expect(filtroDe(mock.chamadas, "target_type", "post")).toBe(true)
      expect(filtroDe(mock.chamadas, "target_id", linha.target_id)).toBe(true)
    })

    it("uma chave truncada não vira 'marcar todos': os filtros faltam e é 400", async () => {
      const mock = mockClient()
      autenticar(mock)
      const resposta = await marcarLido(
        req("POST", `${BASE}/lidos`, JSON.stringify({ grupo: "comment|created|post" })),
      )
      expect(resposta.status).toBe(400)
      expect(mock.chamadas.some((chamada) => chamada.op === "update")).toBe(false)
    })

    it("o aviso de outra pessoa não é alcançado: zero linhas, sem revelar nada", async () => {
      const mock = mockClient({ atualizados: [] })
      autenticar(mock)
      const corpo = await json(
        await marcarLido(req("POST", `${BASE}/lidos`, JSON.stringify({ id: AVISO }))),
      )
      expect(corpo).toEqual({ atualizados: 0 })
    })

    it.each([
      ["sem id nem todos", {}],
      ["id e todos juntos", { id: AVISO, todos: true }],
      ["id fora do formato", { id: "nao-e-uuid" }],
      ["todos que não é booleano verdadeiro", { todos: "sim" }],
      ["corpo vazio", null],
      ["grupo com alvo que não é uuid", { grupo: "comment|created|post|nao-e-uuid" }],
      ["grupo com parte vazia", { grupo: `comment||post|${linha.target_id}` }],
      ["grupo e id juntos", { id: AVISO, grupo: `comment|created|post|${linha.target_id}` }],
    ])("corpo inválido (%s) é 400", async (_rotulo, corpo) => {
      const mock = mockClient()
      autenticar(mock)
      const resposta = await marcarLido(
        req("POST", `${BASE}/lidos`, corpo === null ? "" : JSON.stringify(corpo)),
      )
      expect(resposta.status).toBe(400)
      expect(mock.chamadas.some((chamada) => chamada.op === "update")).toBe(false)
    })

    it("falha de escrita é 503 sem eco da mensagem do banco", async () => {
      const mock = mockClient({ erroNaEscrita: { message: "boom" } })
      autenticar(mock)
      const resposta = await marcarLido(
        req("POST", `${BASE}/lidos`, JSON.stringify({ todos: true })),
      )
      expect(resposta.status).toBe(503)
      const corpo = await json(resposta)
      expect(corpo).toEqual({ erro: "escrita-indisponivel" })
      expect(JSON.stringify(corpo)).not.toContain("boom")
    })
  })

  describe("preferências", () => {
    it.each(["off", "daily", "weekly"])(
      "grava frequência %s sob a sessão",
      async (resumoCidade) => {
        const mock = mockClient()
        autenticar(mock)
        const resposta = await salvarPreferencias(
          req(
            "PATCH",
            `${BASE}/preferencias`,
            JSON.stringify({ ...preferenciaGravada, resumoCidade }),
          ),
        )
        expect(resposta.status).toBe(200)
        expect(mock.chamadas).toContainEqual(
          expect.objectContaining({
            table: "notification_preferences",
            op: "upsert",
            corpo: expect.objectContaining({ user_id: USER, city_digest_frequency: resumoCidade }),
          }),
        )
      },
    )
    it("recusa frequência desconhecida sem gravar", async () => {
      const mock = mockClient()
      autenticar(mock)
      expect(
        (
          await salvarPreferencias(
            req(
              "PATCH",
              `${BASE}/preferencias`,
              JSON.stringify({ ...preferenciaGravada, resumoCidade: "hourly" }),
            ),
          )
        ).status,
      ).toBe(400)
      expect(mock.chamadas.some((chamada) => chamada.op === "upsert")).toBe(false)
    })

    it("devolve o padrão da web quando não há linha gravada", async () => {
      const mock = mockClient()
      autenticar(mock)
      const corpo = await json(await lerPreferencias(req("GET", `${BASE}/preferencias`)))
      const preferencias = corpo["preferencias"] as Record<string, unknown>
      expect(preferencias).toMatchObject({
        resumoCidade: "off",
        comments: true,
        events: true,
        productNews: false,
        indications: true,
        messages: true,
      })
      const canais = preferencias["channels"] as {
        notificationType: string
        channel: string
        enabled: boolean
      }[]
      expect(canais).toHaveLength(15)
      // O e-mail das indicações é o resumo diário: nasce desligado.
      expect(
        canais.find((item) => item.notificationType === "indications" && item.channel === "email"),
      ).toMatchObject({ enabled: false })
      // Push nasce desligado: só entrega com a escolha explícita do canal, e
      // canal ligado que não entrega seria a tela mentindo.
      expect(
        canais.find((item) => item.notificationType === "comments" && item.channel === "push"),
      ).toMatchObject({ enabled: false })
    })

    it("a linha gravada vence o padrão", async () => {
      const mock = mockClient({ preferencia: preferenciaLida, matriz: canaisGravados })
      autenticar(mock)
      const corpo = await json(await lerPreferencias(req("GET", `${BASE}/preferencias`)))
      const canais = (corpo["preferencias"] as Record<string, unknown>)["channels"] as {
        notificationType: string
        channel: string
        enabled: boolean
      }[]
      expect(
        canais.find((item) => item.notificationType === "comments" && item.channel === "email"),
      ).toMatchObject({ enabled: false })
      expect(corpo["preferencias"]).toMatchObject({ events: false, resumoCidade: "weekly" })
    })

    it("grava a escolha com o dono vindo da sessão", async () => {
      const mock = mockClient()
      autenticar(mock)
      const corpo = JSON.stringify({
        ...preferenciaGravada,
        user_id: OUTRA_PESSOA,
        channels: [{ notificationType: "comments", channel: "push", enabled: true }],
      })
      const resposta = await salvarPreferencias(req("PATCH", `${BASE}/preferencias`, corpo))
      expect(resposta.status).toBe(200)
      const gravacoes = mock.chamadas.filter((chamada) => chamada.op === "upsert")
      expect(gravacoes).toHaveLength(2)
      expect(gravacoes[0]?.corpo).toMatchObject({ user_id: USER, comments: true, events: false })
      expect(gravacoes[1]?.corpo).toEqual([
        {
          user_id: USER,
          notification_type: "comments",
          channel: "push",
          enabled: true,
          updated_at: expect.any(String),
        },
      ])
    })

    it("tipo desligado zera o canal informado", async () => {
      const mock = mockClient()
      autenticar(mock)
      const corpo = JSON.stringify({
        ...preferenciaGravada,
        events: false,
        channels: [{ notificationType: "events", channel: "in_app", enabled: true }],
      })
      await salvarPreferencias(req("PATCH", `${BASE}/preferencias`, corpo))
      const matriz = mock.chamadas.find(
        (chamada) =>
          chamada.op === "upsert" && chamada.table === "notification_channel_preferences",
      )
      expect(matriz?.corpo).toMatchObject([{ notification_type: "events", enabled: false }])
    })

    it.each([
      ["tipo booleano ausente", { comments: true, events: true, productNews: false }],
      ["tipo que não é booleano", { ...preferenciaGravada, comments: "sim" }],
      [
        "canal fora da lista",
        {
          ...preferenciaGravada,
          channels: [{ notificationType: "comments", channel: "fax", enabled: true }],
        },
      ],
      [
        "tipo de aviso desconhecido",
        {
          ...preferenciaGravada,
          channels: [{ notificationType: "mentions", channel: "in_app", enabled: true }],
        },
      ],
      [
        "par de canal repetido",
        {
          ...preferenciaGravada,
          channels: [
            { notificationType: "comments", channel: "in_app", enabled: true },
            { notificationType: "comments", channel: "in_app", enabled: false },
          ],
        },
      ],
    ])("corpo inválido (%s) é 400", async (_rotulo, corpo) => {
      const mock = mockClient()
      autenticar(mock)
      const resposta = await salvarPreferencias(
        req("PATCH", `${BASE}/preferencias`, JSON.stringify(corpo)),
      )
      expect(resposta.status).toBe(400)
      expect(mock.chamadas.some((chamada) => chamada.op === "upsert")).toBe(false)
    })

    it("falha de leitura é 503 e falha de escrita também", async () => {
      const leitura = mockClient({ errorTable: "notification_channel_preferences" })
      autenticar(leitura)
      expect((await lerPreferencias(req("GET", `${BASE}/preferencias`))).status).toBe(503)

      const escrita = mockClient({ erroNaEscrita: { message: "boom" } })
      autenticar(escrita)
      const resposta = await salvarPreferencias(
        req("PATCH", `${BASE}/preferencias`, JSON.stringify(preferenciaGravada)),
      )
      expect(resposta.status).toBe(503)
      expect(JSON.stringify(await json(resposta))).not.toContain("boom")
    })
  })
})
