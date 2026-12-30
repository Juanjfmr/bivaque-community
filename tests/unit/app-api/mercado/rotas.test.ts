import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// route.ts reexporta o POST de _criar, que importa a foto (server-only).
vi.mock("server-only", () => ({}))
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/storage/listing-photo", () => ({
  enviarFotoDoAnuncio: vi.fn(),
  FalhaDaFoto: class extends Error {
    constructor(
      readonly status: number,
      mensagem: string,
    ) {
      super(mensagem)
    }
  },
}))
// O bucket é servido pelo cliente de serviço (service_role), como na web.
const { removerObjetos } = vi.hoisted(() => ({ removerObjetos: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => ({
    storage: { from: () => ({ remove: removerObjetos }) },
  }),
}))

import type { AnuncioBruto } from "web/app/api/app/mercado/_comum"
import { PATCH as editar } from "web/app/api/app/mercado/[id]/_editar"
import { POST as interesse } from "web/app/api/app/mercado/[id]/interesse/route"
import { POST as renovar } from "web/app/api/app/mercado/[id]/renovar/route"
import { GET as detalhe } from "web/app/api/app/mercado/[id]/route"
import { DELETE as dessalvar, POST as salvar } from "web/app/api/app/mercado/[id]/salvo/route"
import { POST as situacao } from "web/app/api/app/mercado/[id]/situacao/route"
import { GET as listar } from "web/app/api/app/mercado/route"
import { GET as listarSalvos } from "web/app/api/app/mercado/salvos/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { hojeDoPrazo, somarDias } from "web/lib/listings/prazo"
import { enviarFotoDoAnuncio, FalhaDaFoto } from "web/lib/storage/listing-photo"

const fotoMock = vi.mocked(enviarFotoDoAnuncio)

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const BASE = "http://localhost:3000/api/app/mercado"
const ID = "10000000-0000-4000-8000-000000000001"
const OWNER = "10000000-0000-4000-8000-000000000002"
const USER = "10000000-0000-4000-8000-000000000010"
const DATE = "2026-12-01T12:00:00.000Z"
const CIDADE = "00000000-0000-4000-8000-0000000000aa"
const OUTRA_CIDADE = "00000000-0000-4000-8000-0000000000bb"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}
// Escrita sem corpo não leva content-type: se levar, a rota exige JSON válido.
const headersSemCorpo = { origin: "http://localhost:3000", "x-bivaque-app": "bivaque-spa" }
const context = { params: Promise.resolve({ id: ID }) }

const ANUNCIO: AnuncioBruto = {
  id: ID,
  kind: "item",
  title: "Mesa",
  description: "Mesa de madeira",
  price_cents: 45000,
  neighborhood: "Centro",
  condition: "used",
  category: "casa_moveis",
  status: "active",
  created_at: DATE,
  owner_user_id: OWNER,
  localizacao_publica: null,
  moving_month: null,
  pickup_note: null,
  available_until: null,
  payment_method: null,
  updated_at: DATE,
  localities: { city_name: "Manaus" },
  property_details: null,
  listing_photos: [{ id: "photo-1", path: "fotos/1.jpg", position: 0 }],
}

const IMOVEL: AnuncioBruto = {
  ...ANUNCIO,
  id: "10000000-0000-4000-8000-000000000003",
  kind: "property",
  category: null,
  condition: null,
  price_cents: null,
  property_details: {
    deal: "rent",
    property_type: "apartment",
    bedrooms: 2,
    area_m2: 62,
    condo_fee_cents: 35000,
    rent_cents: 180000,
    sale_price_cents: null,
  },
}

const IMOVEL_VENDA: AnuncioBruto = {
  ...ANUNCIO,
  id: "10000000-0000-4000-8000-000000000004",
  kind: "property",
  category: null,
  condition: null,
  price_cents: null,
  property_details: {
    deal: "sale",
    property_type: "house",
    bedrooms: 3,
    area_m2: 120,
    condo_fee_cents: null,
    rent_cents: null,
    sale_price_cents: 45000000,
  },
}

const IMOVEL_CARO: AnuncioBruto = {
  ...IMOVEL,
  id: "10000000-0000-4000-8000-000000000005",
  property_details: {
    deal: "rent",
    property_type: "apartment",
    bedrooms: 3,
    area_m2: 90,
    condo_fee_cents: 60000,
    rent_cents: 250000,
    sale_price_cents: null,
  },
}

/** Corpo válido de edição (desapego), no mesmo formato do criar. */
const EDICAO_OBJ = {
  titulo: "Mesa de jantar",
  bairro: "Centro",
  preco: "450",
  descricao: "Mesa em bom estado, sem riscos.",
  categoria: "casa_moveis",
  condicao: "used",
}
const EDICAO = JSON.stringify(EDICAO_OBJ)

const EDICAO_FOTO = JSON.stringify({
  ...EDICAO_OBJ,
  foto: { tipo: "image/png", conteudo: "aGVsbG8=" },
})

/** Desapego do próprio titular — o único que a edição aceita ler. */
const MEU_ITEM: AnuncioBruto = { ...ANUNCIO, owner_user_id: USER }

const FOTO_A = {
  id: "10000000-0000-4000-8000-0000000000f1",
  path: `${ID}/0-a.png`,
  position: 0,
}
const FOTO_B = {
  id: "10000000-0000-4000-8000-0000000000f2",
  path: `${ID}/1-b.png`,
  position: 1,
}

type Options = {
  cidade?: { id: string; nome: string } | null
  listings?: (typeof ANUNCIO)[]
  listing?: typeof ANUNCIO | null
  profileName?: string | null
  saved?: boolean
  /** Linhas de `listing_saves` que a lista (GET mercado e GET salvos) lê. */
  saves?: ReadonlyArray<{ listing_id: string; created_at?: string }>
  /** Erro do INSERT em `listing_saves` (23505 = duplicata). */
  insertError?: { code: string; message: string } | null
  /** Linhas que o DELETE devolve na volta (`select`); `[]` é "não havia linha". */
  deleteRows?: ReadonlyArray<{ listing_id: string }>
  deleteError?: { code: string; message: string } | null
  errorTable?: string
  rpcError?: { code?: string; message: string } | null
  writeError?: { code: string; message: string } | null
  rpcData?: unknown
  rpcThrows?: boolean
  nivel?: number
  erroNivel?: boolean
  erroEndereco?: boolean
  /** Linhas de `listing_photos` que a edição lê antes de trocar o conjunto. */
  fotos?: ReadonlyArray<{ id: string; path: string; position: number }>
}

function mockClient(options: Options = {}) {
  const eqCalls: Array<{ table: string; column: string; value: unknown }> = []
  const inCalls: Array<{ table: string; column: string; values: readonly unknown[] }> = []
  const insertCalls: Array<{ table: string; payload: Record<string, unknown> }> = []
  const deleteCalls: Array<{ table: string }> = []
  const orCalls: string[] = []
  const notCalls: string[] = []
  const gteCalls: Array<{ column: string; value: unknown }> = []
  const lteCalls: Array<{ column: string; value: unknown }> = []
  const ilikeCalls: Array<{ column: string; value: unknown }> = []
  const selectCalls: Array<{ table: string; colunas: string }> = []
  const orderCalls: Array<{ column: string; ascending: boolean }> = []
  const rpcCalls: Array<{ name: string; args: Record<string, unknown> }> = []
  const leiturasEndereco: string[] = []
  const updateCalls: Record<string, unknown>[] = []

  /**
   * O valor da linha no caminho que o filtro citou (`property_details.bedrooms`),
   * para a lista falsa obedecer `gte`/`lte` como o PostgREST obedeceria. Sem
   * isto o mock devolveria sempre o mesmo fixture e nenhum teste de filtro
   * provaria que algo foi restringido.
   */
  const valorNoCaminho = (linha: AnuncioBruto, caminho: string): unknown => {
    if (caminho === "price_cents") return linha.price_cents
    const [, coluna] = caminho.split(".")
    const detalhes = linha.property_details as Record<string, unknown> | null
    return detalhes?.[coluna ?? ""] ?? null
  }
  const dentroDaFaixa = (linha: AnuncioBruto): boolean =>
    gteCalls.every(({ column, value }) => {
      const atual = valorNoCaminho(linha, column)
      return typeof atual === "number" && typeof value === "number" && atual >= value
    }) &&
    lteCalls.every(({ column, value }) => {
      const atual = valorNoCaminho(linha, column)
      return typeof atual === "number" && typeof value === "number" && atual <= value
    })

  const rpc = (name: string, args: Record<string, unknown>) => {
    if (name === "my_access_level") {
      rpcCalls.push({ name, args })
      return Promise.resolve(
        options.erroNivel
          ? { data: null, error: { message: "erro" } }
          : { data: options.nivel ?? 2, error: null },
      )
    }
    if (name === "read_listing_address") {
      leiturasEndereco.push(name)
      return Promise.resolve({
        data: "Rua A, 100",
        error: options.erroEndereco ? { message: "erro" } : null,
      })
    }
    if (name === "get_listing_location") return Promise.resolve({ data: [], error: null })
    rpcCalls.push({ name, args })
    if (options.rpcThrows) return Promise.reject(new Error("sem resposta do banco"))
    return Promise.resolve(
      options.rpcError
        ? { data: null, error: options.rpcError }
        : { data: options.rpcData ?? "conversation-1", error: null },
    )
  }

  const storage = {
    from: () => ({
      createSignedUrls: async (paths: string[]) => ({
        data: paths.map((path) => ({ path, signedUrl: `https://assinada/${path}`, error: null })),
        error: null,
      }),
    }),
  }

  const from = vi.fn((table: string) => {
    let atualizando = false
    let operacao: "insert" | "delete" | null = null
    const answer = (single = false) => {
      if (table === "listings" && atualizando && options.writeError) {
        return { data: null, error: options.writeError }
      }
      if (options.errorTable === table) {
        return { data: null, error: { message: "boom", code: "XX000" } }
      }
      if (table === "locality_memberships") {
        const cidade =
          options.cidade === undefined ? { id: CIDADE, nome: "Manaus" } : options.cidade
        return {
          data:
            cidade === null
              ? null
              : { locality_id: cidade.id, localities: { city_name: cidade.nome } },
          error: null,
        }
      }
      if (table === "listings") {
        if (single)
          return {
            data:
              options.listing === null
                ? null
                : { ...(options.listing ?? ANUNCIO), locality_id: CIDADE },
            error: null,
          }
        return { data: (options.listings ?? [ANUNCIO]).filter(dentroDaFaixa), error: null }
      }
      if (table === "profiles") {
        return {
          data:
            options.profileName === null ? null : { display_name: options.profileName ?? "Maria" },
          error: null,
        }
      }
      if (table === "listing_saves" && operacao === "insert") {
        return { data: null, error: options.insertError ?? null }
      }
      if (table === "listing_saves" && operacao === "delete") {
        return {
          data: options.deleteRows ?? [{ listing_id: ID }],
          error: options.deleteError ?? null,
        }
      }
      if (table === "listing_saves") {
        if (single) return { data: options.saved ? { listing_id: ID } : null, error: null }
        return { data: options.saves ?? [], error: null }
      }
      if (table === "listing_photos") return { data: options.fotos ?? [], error: null }
      return { data: null, error: null }
    }
    const query: Record<string, unknown> = {}
    query["select"] = (colunas?: string) => {
      selectCalls.push({ table, colunas: colunas ?? "" })
      return query
    }
    query["insert"] = (payload: Record<string, unknown>) => {
      operacao = "insert"
      insertCalls.push({ table, payload })
      return query
    }
    query["delete"] = () => {
      operacao = "delete"
      deleteCalls.push({ table })
      return query
    }
    query["update"] = (payload: Record<string, unknown>) => {
      atualizando = true
      updateCalls.push(payload)
      return query
    }
    query["eq"] = (column: string, value: unknown) => {
      eqCalls.push({ table, column, value })
      return query
    }
    query["in"] = (column: string, values: readonly unknown[]) => {
      inCalls.push({ table, column, values })
      return query
    }
    query["or"] = (filtro: string) => {
      orCalls.push(filtro)
      return query
    }
    query["not"] = (column: string) => {
      notCalls.push(column)
      return query
    }
    query["gte"] = (column: string, value: unknown) => {
      gteCalls.push({ column, value })
      return query
    }
    query["lte"] = (column: string, value: unknown) => {
      lteCalls.push({ column, value })
      return query
    }
    query["ilike"] = (column: string, value: unknown) => {
      ilikeCalls.push({ column, value })
      return query
    }
    query["order"] = (column: string, opts?: { ascending?: boolean }) => {
      orderCalls.push({ column, ascending: opts?.ascending ?? true })
      return query
    }
    query["limit"] = () => query
    query["maybeSingle"] = async () => answer(true)
    query["single"] = async () => answer(true)
    // biome-ignore lint/suspicious/noThenProperty: reproduz o builder fluente do PostgREST
    Object.defineProperty(query, "then", {
      value: (resolve: (value: unknown) => unknown) => Promise.resolve(resolve(answer())),
    })
    return query
  })

  return {
    client: { from, rpc, storage } as never,
    from,
    eqCalls,
    inCalls,
    insertCalls,
    deleteCalls,
    orCalls,
    notCalls,
    gteCalls,
    lteCalls,
    ilikeCalls,
    selectCalls,
    orderCalls,
    rpcCalls,
    leiturasEndereco,
    updateCalls,
  }
}

function req(method: string, url = BASE, body?: string, requestHeaders = headers) {
  return new NextRequest(url, {
    method,
    headers: requestHeaders,
    ...(body === undefined ? {} : { body }),
  })
}

function authenticate(mock: ReturnType<typeof mockClient>) {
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

describe("rotas de mercado do app", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
  })

  it.each([
    ["GET lista", () => listar(req("GET", `${BASE}?tipo=item`))],
    ["GET salvos", () => listarSalvos(req("GET", `${BASE}/salvos?tipo=item`))],
    ["GET detalhe", () => detalhe(req("GET"), context)],
    [
      "POST interesse",
      () => interesse(req("POST", `${BASE}/${ID}/interesse`, undefined, headersSemCorpo), context),
    ],
    [
      "POST salvo",
      () => salvar(req("POST", `${BASE}/${ID}/salvo`, undefined, headersSemCorpo), context),
    ],
    ["DELETE salvo", () => dessalvar(req("DELETE", `${BASE}/${ID}/salvo`), context)],
    ["PATCH editar", () => editar(req("PATCH", `${BASE}/${ID}`, EDICAO), context)],
    [
      "POST situação",
      () => situacao(req("POST", `${BASE}/${ID}/situacao`, '{"acao":"pause"}'), context),
    ],
  ])("%s recusa ausência de sessão", async (_label, invoke) => {
    expect((await invoke()).status).toBe(401)
  })

  describe("porta do app (CSRF)", () => {
    it("interesse recusa origem fora da lista", async () => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await interesse(
        req("POST", `${BASE}/${ID}/interesse`, undefined, {
          ...headers,
          origin: "https://fora.example",
        }),
        context,
      )
      expect(resposta.status).toBe(403)
      expect(mock.rpcCalls).toHaveLength(0)
    })

    it("interesse por cookie sem o cabeçalho do app é recusado", async () => {
      const mock = mockClient()
      authenticate(mock)
      const semCabecalho = { origin: "http://localhost:3000", "content-type": "application/json" }
      const resposta = await interesse(
        req("POST", `${BASE}/${ID}/interesse`, undefined, semCabecalho),
        context,
      )
      expect(resposta.status).toBe(403)
      expect(mock.rpcCalls).toHaveLength(0)
    })
  })

  describe("lista", () => {
    it.each([
      ["sem tipo", "?"],
      ["tipo inválido", "?tipo=servico"],
      ["ordem inválida", "?tipo=item&ordem=mais-caros"],
      ["quartos com item", "?tipo=item&quartos=2"],
      ["valor_max com item", "?tipo=item&valor_max=1000"],
      ["tipo_imovel com item", "?tipo=item&tipo_imovel=casa"],
      ["tipo_negocio com item", "?tipo=item&tipo_negocio=rent"],
      ["preco_min com imóvel", "?tipo=property&preco_min=10000"],
      ["ordem por preço em imóvel", "?tipo=property&ordem=price_asc"],
      ["q acima do teto", `?tipo=item&q=${"a".repeat(121)}`],
      ["bairro acima do teto", `?tipo=property&bairro=${"a".repeat(81)}`],
      ["tipo_negocio inválido", "?tipo=property&tipo_negocio=doacao"],
      ["quartos fora da faixa", "?tipo=property&quartos=11"],
      ["valor_max não positivo", "?tipo=property&valor_max=0"],
      ["tipo_imovel inválido", "?tipo=property&tipo_imovel=loja"],
      ["limite acima do teto", "?tipo=item&limite=51"],
      ["limite zero", "?tipo=item&limite=0"],
      ["cursor malformado", `?tipo=item&depois=${encodeURIComponent("invalido")}`],
    ])("query inválida (%s) é 400 sem consultar o banco", async (_label, query) => {
      const mock = mockClient()
      authenticate(mock)
      expect((await listar(req("GET", `${BASE}${query}`))).status).toBe(400)
      expect(mock.from).not.toHaveBeenCalled()
    })

    it("mapeia os resultados e só pagina quando a página veio cheia", async () => {
      const cheia = mockClient({ listings: [ANUNCIO] })
      authenticate(cheia)
      const corpo = await json(await listar(req("GET", `${BASE}?tipo=item&limite=1`)))
      expect(corpo["cidade"]).toBe("Manaus")
      expect(corpo["proximo"]).toBe(`${DATE}|${ID}`)
      expect(corpo["anuncios"]).toEqual([
        {
          id: ID,
          tipo: "item",
          titulo: "Mesa",
          descricao: "Mesa de madeira",
          precoCents: 45000,
          deal: null,
          bairro: "Centro",
          cidade: "Manaus",
          // RUN-175: campo aditivo — a tela mostra a escolha real do anunciante.
          localizacaoPublica: null,
          // V1-005: mês previsto da Mudança (MM/AAAA); nulo fora da coleção.
          mesDaMudanca: null,
          status: "active",
          condicao: "used",
          categoria: "casa_moveis",
          quartos: null,
          tipoImovel: null,
          areaM2: null,
          condoFeeCents: null,
          foto: "https://assinada/fotos/1.jpg",
          salvo: false,
          criadoEm: DATE,
        },
      ])

      const curta = mockClient({ listings: [ANUNCIO] })
      authenticate(curta)
      const outra = await json(await listar(req("GET", `${BASE}?tipo=item&limite=2`)))
      expect(outra["proximo"]).toBeNull()
    })

    it("anúncio sem foto devolve foto null, nunca o caminho do bucket", async () => {
      const mock = mockClient({ listings: [{ ...ANUNCIO, listing_photos: null }] })
      authenticate(mock)
      const corpo = await json(await listar(req("GET", `${BASE}?tipo=item`)))
      const anuncio = (corpo["anuncios"] as Record<string, unknown>[])[0]
      expect(anuncio?.["foto"]).toBeNull()
      expect(JSON.stringify(corpo)).not.toContain("listing_photos")
    })

    it("mapeia o satélite do imóvel e o preço vem do aluguel", async () => {
      const mock = mockClient({ listings: [IMOVEL] })
      authenticate(mock)
      const corpo = await json(await listar(req("GET", `${BASE}?tipo=property`)))
      expect(corpo["anuncios"]).toEqual([
        expect.objectContaining({
          tipo: "property",
          precoCents: 180000,
          deal: "rent",
          quartos: 2,
          tipoImovel: "apartment",
          areaM2: 62,
          condoFeeCents: 35000,
        }),
      ])
    })

    it("imóvel de venda usa o preço de venda", async () => {
      const mock = mockClient({ listings: [IMOVEL_VENDA] })
      authenticate(mock)
      const corpo = await json(await listar(req("GET", `${BASE}?tipo=property`)))
      expect(corpo["anuncios"]).toEqual([
        expect.objectContaining({
          tipo: "property",
          precoCents: 45000000,
          deal: "sale",
        }),
      ])
    })

    it("price_cents presente vence o preço do satélite", async () => {
      const mock = mockClient({ listings: [{ ...IMOVEL, price_cents: 9999 }] })
      authenticate(mock)
      const corpo = await json(await listar(req("GET", `${BASE}?tipo=property`)))
      expect(corpo["anuncios"]).toEqual([
        expect.objectContaining({
          precoCents: 9999,
          deal: "rent",
        }),
      ])
    })

    it("usa o cursor composto no recente", async () => {
      const mock = mockClient({ listings: [] })
      authenticate(mock)
      await listar(req("GET", `${BASE}?tipo=item&depois=${encodeURIComponent(`${DATE}|${ID}`)}`))
      expect(mock.orCalls[0]).toBe(
        `created_at.lt."${DATE}",and(created_at.eq."${DATE}",id.lt.${ID})`,
      )
    })

    it("ordenar por preço exclui nulos e usa o cursor de centavos", async () => {
      const mock = mockClient({ listings: [] })
      authenticate(mock)
      await listar(
        req("GET", `${BASE}?tipo=item&ordem=price_asc&depois=${encodeURIComponent(`45000|${ID}`)}`),
      )
      expect(mock.notCalls).toContain("price_cents")
      expect(mock.orCalls[0]).toBe(`price_cents.gt.45000,and(price_cents.eq.45000,id.lt.${ID})`)
      expect(mock.orderCalls).toContainEqual({ column: "price_cents", ascending: true })
    })

    it("a cidade é a da sessão, pelo vínculo current", async () => {
      const mock = mockClient({ listings: [] })
      authenticate(mock)
      await listar(req("GET", `${BASE}?tipo=item&locality_id=${OUTRA_CIDADE}`))
      expect(mock.eqCalls).toContainEqual({
        table: "locality_memberships",
        column: "user_id",
        value: USER,
      })
      expect(mock.eqCalls).toContainEqual({
        table: "locality_memberships",
        column: "kind",
        value: "current",
      })
      expect(mock.eqCalls).toContainEqual({
        table: "listings",
        column: "locality_id",
        value: CIDADE,
      })
      expect(mock.eqCalls).not.toContainEqual({
        table: "listings",
        column: "locality_id",
        value: OUTRA_CIDADE,
      })
    })

    it("a lista só pede anúncio ativo — o pausado/vendido não entra (S6)", async () => {
      const mock = mockClient({ listings: [IMOVEL] })
      authenticate(mock)
      await listar(req("GET", `${BASE}?tipo=property`))
      expect(mock.eqCalls).toContainEqual({
        table: "listings",
        column: "status",
        value: "active",
      })
    })

    it("a lista de imóveis pede o satélite com !inner; o desapego segue no left join", async () => {
      const imovel = mockClient({ listings: [IMOVEL] })
      authenticate(imovel)
      await listar(req("GET", `${BASE}?tipo=property`))
      const colunasDoImovel = imovel.selectCalls.find(({ table }) => table === "listings")
      expect(colunasDoImovel?.colunas).toContain("property_details!inner(")

      const desapego = mockClient({ listings: [ANUNCIO] })
      authenticate(desapego)
      await listar(req("GET", `${BASE}?tipo=item`))
      const colunasDoItem = desapego.selectCalls.find(({ table }) => table === "listings")
      // Sem `!inner`: item legítimo não tem satélite e não pode sumir.
      expect(colunasDoItem?.colunas).toContain("property_details(")
      expect(colunasDoItem?.colunas).not.toContain("!inner")
    })

    it("deal, tipo do imóvel e quartos restringem o PAI pelo satélite", async () => {
      const mock = mockClient({ listings: [IMOVEL] })
      authenticate(mock)
      const corpo = await json(
        await listar(
          req("GET", `${BASE}?tipo=property&tipo_negocio=rent&tipo_imovel=apartamento&quartos=2`),
        ),
      )
      expect(mock.eqCalls).toContainEqual({
        table: "listings",
        column: "property_details.deal",
        value: "rent",
      })
      expect(mock.eqCalls).toContainEqual({
        table: "listings",
        column: "property_details.property_type",
        value: "apartment",
      })
      expect(mock.gteCalls).toContainEqual({ column: "property_details.bedrooms", value: 2 })
      // Quartos 3 não devolve o imóvel de 2: quem restringe é a query, não a tela.
      expect(corpo["anuncios"]).toEqual([expect.objectContaining({ id: IMOVEL.id })])
    })

    it("quartos acima do imóvel não devolve nada — e não é lista vazia silenciosa", async () => {
      const mock = mockClient({ listings: [IMOVEL, IMOVEL_CARO] })
      authenticate(mock)
      const corpo = await json(await listar(req("GET", `${BASE}?tipo=property&quartos=3`)))
      expect(mock.gteCalls).toContainEqual({ column: "property_details.bedrooms", value: 3 })
      expect(corpo["anuncios"]).toEqual([expect.objectContaining({ id: IMOVEL_CARO.id })])
    })

    it("o teto de valor usa a coluna do negócio: aluguel fica, venda sem aluguel sai", async () => {
      const mock = mockClient({ listings: [IMOVEL, IMOVEL_CARO, IMOVEL_VENDA] })
      authenticate(mock)
      const corpo = await json(await listar(req("GET", `${BASE}?tipo=property&valor_max=2000`)))
      expect(mock.lteCalls).toContainEqual({
        column: "property_details.rent_cents",
        value: 200000,
      })
      // O furo antigo era o inverso: o imóvel (price_cents NULL) sumia. Agora o
      // que está DENTRO do teto fica, o que passa de R$ 2.000 sai, e o de venda
      // (sem aluguel) não entra num teto de aluguel.
      expect(corpo["anuncios"]).toEqual([expect.objectContaining({ id: IMOVEL.id })])
    })

    it("com tipo_negocio=sale o teto vai para o preço de venda", async () => {
      const mock = mockClient({ listings: [IMOVEL, IMOVEL_VENDA] })
      authenticate(mock)
      const corpo = await json(
        await listar(req("GET", `${BASE}?tipo=property&tipo_negocio=sale&valor_max=500000`)),
      )
      expect(mock.lteCalls).toContainEqual({
        column: "property_details.sale_price_cents",
        value: 50000000,
      })
      expect(corpo["anuncios"]).toEqual([expect.objectContaining({ id: IMOVEL_VENDA.id })])
    })

    it("q e bairro buscam no título e no bairro, sem inventar descrição", async () => {
      const mock = mockClient({ listings: [IMOVEL] })
      authenticate(mock)
      await listar(req("GET", `${BASE}?tipo=property&q=casa&bairro=centro`))
      expect(mock.ilikeCalls).toEqual([
        { column: "title", value: "%casa%" },
        { column: "neighborhood", value: "%centro%" },
      ])
    })

    it("q e bairro são literais: curingas do usuário não viram padrão", async () => {
      const mock = mockClient({ listings: [ANUNCIO] })
      authenticate(mock)
      await listar(
        req(
          "GET",
          `${BASE}?tipo=item&q=${encodeURIComponent("50%_off*")}&bairro=${encodeURIComponent("a_b")}`,
        ),
      )
      expect(mock.ilikeCalls).toEqual([
        { column: "title", value: String.raw`%50\%\_off%` },
        { column: "neighborhood", value: String.raw`%a\_b%` },
      ])
    })

    it("no desapego a faixa de preço é price_cents e não toca o satélite", async () => {
      const mock = mockClient({ listings: [ANUNCIO] })
      authenticate(mock)
      const corpo = await json(
        await listar(req("GET", `${BASE}?tipo=item&preco_min=10000&preco_max=99900`)),
      )
      expect(mock.gteCalls).toContainEqual({ column: "price_cents", value: 10000 })
      expect(mock.lteCalls).toContainEqual({ column: "price_cents", value: 99900 })
      expect(mock.gteCalls.some(({ column }) => column.startsWith("property_details"))).toBe(false)
      expect(mock.lteCalls.some(({ column }) => column.startsWith("property_details"))).toBe(false)
      expect(corpo["anuncios"]).toEqual([expect.objectContaining({ id: ANUNCIO.id })])
    })

    it("sem vínculo de cidade a lista é vazia, não erro", async () => {
      const mock = mockClient({ cidade: null })
      authenticate(mock)
      const resposta = await listar(req("GET", `${BASE}?tipo=item`))
      expect(resposta.status).toBe(200)
      expect(await json(resposta)).toEqual({ anuncios: [], proximo: null, cidade: null })
    })

    it("falha de leitura vira 503, nunca lista vazia", async () => {
      const mock = mockClient({ errorTable: "listings" })
      authenticate(mock)
      const resposta = await listar(req("GET", `${BASE}?tipo=item`))
      expect(resposta.status).toBe(503)
      expect(await json(resposta)).toEqual({ erro: "leitura-indisponivel" })
    })
  })

  describe("detalhe", () => {
    it.each([
      { nivel: 1, dono: false, escolha: "exata", endereco: null, restrito: true, leituras: 1 },
      {
        nivel: 2,
        dono: false,
        escolha: "exata",
        endereco: "Rua A, 100",
        restrito: false,
        leituras: 1,
      },
      {
        nivel: 1,
        dono: true,
        escolha: "exata",
        endereco: "Rua A, 100",
        restrito: false,
        leituras: 1,
      },
      { nivel: 2, dono: true, escolha: "aproximada", endereco: null, restrito: false, leituras: 0 },
      {
        nivel: 1,
        dono: false,
        escolha: "aproximada",
        endereco: null,
        restrito: false,
        leituras: 0,
      },
    ])("protege endereço: $escolha, nível $nivel, dono $dono", async (cenario) => {
      const mock = mockClient({
        nivel: cenario.nivel,
        listing: {
          ...ANUNCIO,
          owner_user_id: cenario.dono ? USER : OWNER,
          localizacao_publica: cenario.escolha,
        },
      })
      authenticate(mock)
      const resposta = await detalhe(req("GET"), context)
      expect(resposta.status).toBe(200)
      expect((await json(resposta))["anuncio"]).toMatchObject({
        endereco: cenario.endereco,
        enderecoRestrito: cenario.restrito,
      })
      expect(mock.leiturasEndereco).toHaveLength(cenario.leituras)
    })

    it("falha da leitura de endereço devolve 503", async () => {
      const mock = mockClient({
        listing: { ...ANUNCIO, localizacao_publica: "exata" },
        erroEndereco: true,
      })
      authenticate(mock)
      expect((await detalhe(req("GET"), context)).status).toBe(503)
    })
    it("devolve dono, autoria, salvo e as fotos assinadas", async () => {
      const mock = mockClient({ saved: true, profileName: "Dona da Vila" })
      authenticate(mock)
      const corpo = await json(await detalhe(req("GET"), context))
      expect(corpo["anuncio"]).toMatchObject({
        id: ID,
        tipo: "item",
        titulo: "Mesa",
        endereco: null,
        donoNome: "Dona da Vila",
        donoId: OWNER,
        meu: false,
        salvo: true,
        fotos: ["https://assinada/fotos/1.jpg"],
      })
    })

    it("identifica o próprio anúncio apenas por meu", async () => {
      const mock = mockClient({ listing: { ...ANUNCIO, owner_user_id: USER } })
      authenticate(mock)
      const corpo = await json(await detalhe(req("GET"), context))
      expect(corpo["anuncio"]).toMatchObject({ meu: true, donoId: USER })
    })

    it("sem address o endereço é null, a localização aproximada cobre", async () => {
      const mock = mockClient({ listing: { ...ANUNCIO, address: null } })
      authenticate(mock)
      const corpo = await json(await detalhe(req("GET"), context))
      const anuncio = corpo["anuncio"] as Record<string, unknown>
      expect(anuncio["endereco"]).toBeNull()
      expect(anuncio["bairro"]).toBe("Centro")
    })

    it("anúncio inexistente é 404", async () => {
      const mock = mockClient({ listing: null })
      authenticate(mock)
      expect((await detalhe(req("GET"), context)).status).toBe(404)
    })

    it("id fora do formato é 404, sem consultar o banco", async () => {
      const mock = mockClient()
      authenticate(mock)
      const invalido = { params: Promise.resolve({ id: "nao-e-uuid" }) }
      expect((await detalhe(req("GET"), invalido)).status).toBe(404)
      expect(mock.from).not.toHaveBeenCalled()
    })

    it("falha de leitura do anúncio é 503", async () => {
      const mock = mockClient({ errorTable: "listings" })
      authenticate(mock)
      expect((await detalhe(req("GET"), context)).status).toBe(503)
    })

    it("falha de leitura dos salvos é 503, nunca salvo falso", async () => {
      const mock = mockClient({ errorTable: "listing_saves" })
      authenticate(mock)
      const resposta = await detalhe(req("GET"), context)
      expect(resposta.status).toBe(503)
      expect(await json(resposta)).toEqual({ erro: "leitura-indisponivel" })
    })
  })

  describe("interesse", () => {
    it("traduz a exigência de nível", async () => {
      const mock = mockClient({ rpcError: { code: "42501", message: "level_two_required" } })
      authenticate(mock)
      const resposta = await interesse(
        req("POST", `${BASE}/${ID}/interesse`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(403)
      expect(await json(resposta)).toEqual({
        erro: "nivel-dois-necessario",
        motivo: "Confirme com seu e-mail funcional ou um documento para usar esta parte.",
        caminhos: ["email-funcional", "documento"],
      })
    })
    it("abre ou reaproveita a conversa com quem anunciou", async () => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await interesse(
        req("POST", `${BASE}/${ID}/interesse`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(200)
      expect(await json(resposta)).toEqual({ conversaId: "conversation-1" })
      expect(mock.rpcCalls).toEqual([
        {
          name: "open_conversation",
          args: { p_other_user_id: OWNER, p_context_type: "listing", p_context_id: ID },
        },
      ])
    })

    it.each([
      ["sem cidade atual", null],
      ["em outra cidade", { id: OUTRA_CIDADE, nome: "Outra cidade" }],
    ])("recusa interesse %s antes da RPC", async (_caso, cidade) => {
      const mock = mockClient({ cidade })
      authenticate(mock)
      const resposta = await interesse(req("POST", `${BASE}/${ID}/interesse`, "{}"), context)
      expect(resposta.status).toBe(403)
      expect(await json(resposta)).toMatchObject({ erro: "de-outra-cidade" })
      expect(mock.rpcCalls).toHaveLength(0)
      expect(mock.eqCalls).toContainEqual({
        table: "locality_memberships",
        column: "kind",
        value: "current",
      })
    })

    it("falha ao consultar a cidade recusa a escrita sem chamar a RPC", async () => {
      const mock = mockClient({ errorTable: "locality_memberships" })
      authenticate(mock)
      const resposta = await interesse(req("POST", `${BASE}/${ID}/interesse`, "{}"), context)
      expect(resposta.status).toBe(503)
      expect(await json(resposta)).toEqual({ erro: "escrita-indisponivel" })
      expect(mock.rpcCalls).toHaveLength(0)
    })

    it("corpo {} com content-type JSON também abre", async () => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await interesse(req("POST", `${BASE}/${ID}/interesse`, "{}"), context)
      expect(resposta.status).toBe(200)
      expect(await json(resposta)).toEqual({ conversaId: "conversation-1" })
    })

    it("o próprio dono não abre conversa consigo, sem chamar a RPC", async () => {
      const mock = mockClient({ listing: { ...ANUNCIO, owner_user_id: USER } })
      authenticate(mock)
      const resposta = await interesse(
        req("POST", `${BASE}/${ID}/interesse`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(400)
      expect(await json(resposta)).toEqual({
        erro: "dados-invalidos",
        mensagem: "Você não pode abrir conversa com o seu próprio anúncio.",
      })
      expect(mock.rpcCalls).toHaveLength(0)
    })

    it("recusa de RLS vira 403 recusado, sem ecoar a mensagem do Postgres", async () => {
      const mock = mockClient({ rpcError: { code: "42501", message: "new row violates rls" } })
      authenticate(mock)
      const resposta = await interesse(
        req("POST", `${BASE}/${ID}/interesse`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(403)
      const corpo = await json(resposta)
      expect(corpo).toEqual({
        erro: "recusado",
        mensagem: "Não é possível abrir conversa com esta pessoa.",
      })
      expect(JSON.stringify(corpo)).not.toContain("rls")
    })

    it("argumento inválido da RPC é 400, sem ecoar o Postgres", async () => {
      const mock = mockClient({ rpcError: { code: "22023", message: "invalid parameter" } })
      authenticate(mock)
      const resposta = await interesse(
        req("POST", `${BASE}/${ID}/interesse`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(400)
      expect(await json(resposta)).toEqual({
        erro: "dados-invalidos",
        mensagem: "Revise os dados do anúncio: algo não é aceito.",
      })
    })

    it("anúncio inexistente é 404", async () => {
      const mock = mockClient({ listing: null })
      authenticate(mock)
      expect(
        (
          await interesse(
            req("POST", `${BASE}/${ID}/interesse`, undefined, headersSemCorpo),
            context,
          )
        ).status,
      ).toBe(404)
    })

    it("id fora do formato é 404, sem consultar o banco", async () => {
      const mock = mockClient()
      authenticate(mock)
      const invalido = { params: Promise.resolve({ id: "nao-e-uuid" }) }
      expect(
        (
          await interesse(
            req("POST", `${BASE}/nao-e-uuid/interesse`, undefined, headersSemCorpo),
            invalido,
          )
        ).status,
      ).toBe(404)
      expect(mock.from).not.toHaveBeenCalled()
    })

    it("content-type que não é JSON é 400", async () => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await interesse(
        req("POST", `${BASE}/${ID}/interesse`, "corpo", {
          origin: "http://localhost:3000",
          "x-bivaque-app": "bivaque-spa",
          "content-type": "text/plain",
        }),
        context,
      )
      expect(resposta.status).toBe(400)
      expect(mock.rpcCalls).toHaveLength(0)
    })

    it("corpo JSON inválido é 400", async () => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await interesse(req("POST", `${BASE}/${ID}/interesse`, "não json"), context)
      expect(resposta.status).toBe(400)
      expect(mock.rpcCalls).toHaveLength(0)
    })

    it("falha de leitura do anúncio é 503", async () => {
      const mock = mockClient({ errorTable: "listings" })
      authenticate(mock)
      const resposta = await interesse(
        req("POST", `${BASE}/${ID}/interesse`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(503)
      expect(await json(resposta)).toEqual({ erro: "escrita-indisponivel" })
    })

    it("falha genérica da RPC é 503", async () => {
      const mock = mockClient({ rpcError: { code: "XX000", message: "boom" } })
      authenticate(mock)
      const resposta = await interesse(
        req("POST", `${BASE}/${ID}/interesse`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(503)
      expect(await json(resposta)).toEqual({ erro: "escrita-indisponivel" })
    })
  })

  describe("editar (PATCH)", () => {
    it("não lê endereço de anúncio de outra pessoa", async () => {
      const mock = mockClient({ listing: ANUNCIO })
      authenticate(mock)
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO), context)
      expect(resposta.status).toBe(404)
      expect(mock.leiturasEndereco).toEqual([])
      expect(mock.updateCalls).toEqual([])
    })
    it("o dono grava os campos validados e a situação não sai daqui", async () => {
      const mock = mockClient({ listing: MEU_ITEM })
      authenticate(mock)
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO), context)
      expect(resposta.status).toBe(200)
      expect(await json(resposta)).toEqual({ anuncio: { id: ID } })
      // O dono vem da sessão, nunca do corpo: as duas leituras filtram por ele.
      expect(mock.eqCalls).toContainEqual({
        table: "listings",
        column: "owner_user_id",
        value: USER,
      })
      const payload = mock.updateCalls[0]
      expect(payload).toMatchObject({
        title: "Mesa de jantar",
        description: "Mesa em bom estado, sem riscos.",
        price_cents: 45000,
        category: "casa_moveis",
        condition: "used",
        neighborhood: "Centro",
      })
      expect(payload).not.toHaveProperty("status")
      // Endereço ausente no corpo preserva o gravado (regra do formulário da web).
      expect(payload?.["address"]).toBe("Rua A, 100")
    })

    it("não dono (invisível sob RLS) é 404, sem gravar", async () => {
      const mock = mockClient({ listing: null })
      authenticate(mock)
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO), context)
      expect(resposta.status).toBe(404)
      expect(await json(resposta)).toEqual({ erro: "anuncio-nao-encontrado" })
      expect(mock.updateCalls).toHaveLength(0)
    })

    it("corpo de desapego num imóvel é 400, e nada é gravado", async () => {
      // RUN-164: o imóvel tem edição própria (tests/unit/app-api/mercado/imovel.test.ts);
      // aqui se prova só que o corpo do desapego não atravessa o tipo.
      const mock = mockClient({ listing: { ...IMOVEL, owner_user_id: USER } })
      authenticate(mock)
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO), context)
      expect(resposta.status).toBe(400)
      expect(await json(resposta)).toMatchObject({ erro: "dados-invalidos" })
      expect(mock.updateCalls).toHaveLength(0)
    })

    it("campos obrigatórios ausentes são 400 sem gravar", async () => {
      const mock = mockClient({ listing: MEU_ITEM })
      authenticate(mock)
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, '{"titulo":"Mesa"}'), context)
      expect(resposta.status).toBe(400)
      expect(await json(resposta)).toEqual({ erro: "dados-invalidos" })
      // A rota lê o anúncio para saber o tipo (item ou imóvel) antes de validar;
      // o que não acontece é a escrita.
      expect(mock.updateCalls).toHaveLength(0)
    })

    it("a validação da web devolve os campos em erro, sem gravar", async () => {
      const mock = mockClient({ listing: MEU_ITEM })
      authenticate(mock)
      const resposta = await editar(
        req("PATCH", `${BASE}/${ID}`, JSON.stringify({ ...EDICAO_OBJ, titulo: "ab", preco: "x" })),
        context,
      )
      expect(resposta.status).toBe(400)
      const corpo = await json(resposta)
      expect(corpo).toMatchObject({ erro: "dados-invalidos" })
      expect(corpo["campos"]).toMatchObject({
        title: expect.any(String),
        price: expect.any(String),
      })
      expect(mock.updateCalls).toHaveLength(0)
    })

    it("foto inválida é 400 antes de tocar o banco", async () => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await editar(
        req(
          "PATCH",
          `${BASE}/${ID}`,
          JSON.stringify({ ...EDICAO_OBJ, foto: { tipo: "image/gif", conteudo: "aGVsbG8=" } }),
        ),
        context,
      )
      expect(resposta.status).toBe(400)
      expect(await json(resposta)).toEqual({ erro: "foto-invalida" })
      expect(mock.from).not.toHaveBeenCalled()
    })

    it("com foto a capa troca pela pasta do próprio anúncio", async () => {
      const mock = mockClient({ listing: MEU_ITEM })
      authenticate(mock)
      fotoMock.mockResolvedValue("b1000000/0-foto.png")
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO_FOTO), context)
      expect(resposta.status).toBe(200)
      expect(mock.rpcCalls.filter((chamada) => chamada.name !== "my_access_level")).toEqual([
        {
          name: "set_listing_photos",
          args: {
            p_listing_id: ID,
            p_paths: ["b1000000/0-foto.png"],
            p_new_paths: ["b1000000/0-foto.png"],
          },
        },
      ])
    })

    it("a capa trocada pelo cliente antigo preserva as outras fotos", async () => {
      const mock = mockClient({ listing: MEU_ITEM, fotos: [FOTO_B, FOTO_A], rpcData: [] })
      authenticate(mock)
      fotoMock.mockResolvedValue(`${ID}/0-novo.png`)
      expect((await editar(req("PATCH", `${BASE}/${ID}`, EDICAO_FOTO), context)).status).toBe(200)
      expect(mock.rpcCalls.at(-1)?.args).toEqual({
        p_listing_id: ID,
        p_paths: [`${ID}/0-novo.png`, FOTO_B.path],
        p_new_paths: [`${ID}/0-novo.png`],
      })
    })

    it("`fotos` grava o conjunto na ordem pedida, misturando gravada e nova", async () => {
      const mock = mockClient({ listing: MEU_ITEM, fotos: [FOTO_A, FOTO_B], rpcData: [] })
      authenticate(mock)
      fotoMock.mockResolvedValue(`${ID}/1-nova.png`)
      const fotos = [{ id: FOTO_B.id }, { tipo: "image/png", conteudo: "aGVsbG8=" }]
      const corpo = JSON.stringify({ ...EDICAO_OBJ, fotos })
      expect((await editar(req("PATCH", `${BASE}/${ID}`, corpo), context)).status).toBe(200)
      expect(mock.rpcCalls.at(-1)?.args).toEqual({
        p_listing_id: ID,
        p_paths: [FOTO_B.path, `${ID}/1-nova.png`],
        p_new_paths: [`${ID}/1-nova.png`],
      })
    })

    it("foto que não é deste anúncio é 409, sem upload nem troca", async () => {
      const mock = mockClient({ listing: MEU_ITEM, fotos: [FOTO_A] })
      authenticate(mock)
      const corpo = JSON.stringify({ ...EDICAO_OBJ, fotos: [{ id: FOTO_B.id }] })
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, corpo), context)
      expect(resposta.status).toBe(409)
      expect(await json(resposta)).toMatchObject({ erro: "fotos-mudaram" })
      expect(fotoMock).not.toHaveBeenCalled()
      expect(mock.rpcCalls.map((chamada) => chamada.name)).not.toContain("set_listing_photos")
    })

    it("uma foto recusada derruba o envio inteiro e limpa o que já subiu", async () => {
      const mock = mockClient({ listing: MEU_ITEM })
      authenticate(mock)
      fotoMock
        .mockResolvedValueOnce(`${ID}/0-boa.png`)
        .mockRejectedValueOnce(new FalhaDaFoto(400, "Envie uma imagem válida."))
      removerObjetos.mockResolvedValue({ error: null })
      const nova = { tipo: "image/png", conteudo: "aGVsbG8=" }
      const corpo = JSON.stringify({ ...EDICAO_OBJ, fotos: [nova, nova] })
      expect((await editar(req("PATCH", `${BASE}/${ID}`, corpo), context)).status).toBe(400)
      expect(removerObjetos).toHaveBeenCalledWith([`${ID}/0-boa.png`])
      expect(mock.rpcCalls.map((chamada) => chamada.name)).not.toContain("set_listing_photos")
    })

    it("pagamento ausente preserva, vazio limpa, doação apaga e valor de fora é 400", async () => {
      for (const [extra, esperado] of [
        [{}, undefined],
        [{ pagamento: null }, null],
        [{ pagamento: "pix" }, "pix"],
        [{ preco: "0", pagamento: "pix" }, null],
      ] as const) {
        const mock = mockClient({ listing: MEU_ITEM })
        authenticate(mock)
        const corpo = JSON.stringify({ ...EDICAO_OBJ, ...extra })
        expect((await editar(req("PATCH", `${BASE}/${ID}`, corpo), context)).status).toBe(200)
        expect(mock.updateCalls[0]?.["payment_method"]).toBe(esperado)
      }
      const mock = mockClient({ listing: MEU_ITEM })
      authenticate(mock)
      const corpo = JSON.stringify({ ...EDICAO_OBJ, pagamento: "boleto" })
      expect((await editar(req("PATCH", `${BASE}/${ID}`, corpo), context)).status).toBe(400)
      expect(mock.updateCalls).toEqual([])
    })

    it("a troca da capa apaga do bucket só os caminhos antigos da pasta do anúncio", async () => {
      const mock = mockClient({
        listing: MEU_ITEM,
        rpcData: [`${ID}/0-um.png`, `${ID}/0-dois.png`, "fora-da-pasta/0.png"],
      })
      authenticate(mock)
      fotoMock.mockResolvedValue(`${ID}/0-novo.png`)
      removerObjetos.mockResolvedValue({ error: null })
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO_FOTO), context)
      expect(resposta.status).toBe(200)
      expect(removerObjetos).toHaveBeenCalledTimes(1)
      expect(removerObjetos).toHaveBeenCalledWith([`${ID}/0-um.png`, `${ID}/0-dois.png`])
    })

    it("sem caminhos antigos não há apagamento no bucket", async () => {
      const mock = mockClient({ listing: MEU_ITEM, rpcData: [] })
      authenticate(mock)
      fotoMock.mockResolvedValue(`${ID}/0-novo.png`)
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO_FOTO), context)
      expect(resposta.status).toBe(200)
      expect(removerObjetos).not.toHaveBeenCalled()
    })

    it("recusa SQL definitiva da RPC apaga o objeto novo, que ficou sem linha", async () => {
      const mock = mockClient({ listing: MEU_ITEM, rpcError: { code: "42501", message: "rls" } })
      authenticate(mock)
      fotoMock.mockResolvedValue(`${ID}/0-novo.png`)
      removerObjetos.mockResolvedValue({ error: null })
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO_FOTO), context)
      expect(resposta.status).toBe(503)
      expect(removerObjetos).toHaveBeenCalledWith([`${ID}/0-novo.png`])
    })

    it.each([
      ["erro sem SQLSTATE", { message: "gateway indisponível" }],
      ["código PostgREST", { code: "PGRST500", message: "upstream" }],
      ["sem resposta do transporte", null],
    ])("falha inconclusiva (%s) não apaga nada do bucket", async (_caso, rpcError) => {
      const mock = mockClient({
        listing: MEU_ITEM,
        ...(rpcError === null ? { rpcThrows: true } : { rpcError }),
      })
      authenticate(mock)
      fotoMock.mockResolvedValue(`${ID}/0-novo.png`)
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO_FOTO), context)
      expect(resposta.status).toBe(503)
      expect(removerObjetos).not.toHaveBeenCalled()
    })

    it("a falha da foto vem com o status e a mensagem do helper", async () => {
      const mock = mockClient({ listing: MEU_ITEM })
      authenticate(mock)
      fotoMock.mockRejectedValue(new FalhaDaFoto(400, "Envie uma imagem JPEG, PNG ou WebP válida."))
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO_FOTO), context)
      expect(resposta.status).toBe(400)
      expect(await json(resposta)).toEqual({
        erro: "falha-na-foto",
        mensagem: "Envie uma imagem JPEG, PNG ou WebP válida.",
      })
      expect(mock.rpcCalls.map(({ name }) => name)).toEqual(["my_access_level"])
    })

    it("recusa de RLS na escrita vira 403 sem ecoar o Postgres", async () => {
      const mock = mockClient({ listing: MEU_ITEM, writeError: { code: "42501", message: "rls" } })
      authenticate(mock)
      const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO), context)
      expect(resposta.status).toBe(403)
      const corpo = await json(resposta)
      expect(corpo).toEqual({
        erro: "recusado",
        mensagem: "Sua conta não pode editar este anúncio.",
      })
      expect(JSON.stringify(corpo)).not.toContain("rls")
    })

    it("falha de leitura do anúncio é 503", async () => {
      const mock = mockClient({ errorTable: "listings" })
      authenticate(mock)
      expect((await editar(req("PATCH", `${BASE}/${ID}`, EDICAO), context)).status).toBe(503)
    })

    it("id fora do formato é 404, sem consultar o banco", async () => {
      const mock = mockClient()
      authenticate(mock)
      const invalido = { params: Promise.resolve({ id: "nao-e-uuid" }) }
      expect((await editar(req("PATCH", `${BASE}/nao-e-uuid`, EDICAO), invalido)).status).toBe(404)
      expect(mock.from).not.toHaveBeenCalled()
    })

    it("recusa origem fora da lista e cookie sem o cabeçalho do app", async () => {
      const origem = mockClient()
      authenticate(origem)
      const fora = await editar(
        req("PATCH", `${BASE}/${ID}`, EDICAO, { ...headers, origin: "https://fora.example" }),
        context,
      )
      expect(fora.status).toBe(403)
      expect(origem.from).not.toHaveBeenCalled()

      const cabecalho = mockClient()
      authenticate(cabecalho)
      const semApp = await editar(
        req("PATCH", `${BASE}/${ID}`, EDICAO, {
          origin: "http://localhost:3000",
          "content-type": "application/json",
        }),
        context,
      )
      expect(semApp.status).toBe(403)
      expect(cabecalho.from).not.toHaveBeenCalled()
    })

    it("content-type que não é JSON é 400", async () => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await editar(
        req("PATCH", `${BASE}/${ID}`, "corpo", {
          origin: "http://localhost:3000",
          "x-bivaque-app": "bivaque-spa",
          "content-type": "text/plain",
        }),
        context,
      )
      expect(resposta.status).toBe(400)
      expect(mock.from).not.toHaveBeenCalled()
    })
  })

  describe("prazo na lista", () => {
    const dia = (deslocamento: number) => somarDias(hojeDoPrazo(), deslocamento)
    const VENCIDO: AnuncioBruto = { ...MEU_ITEM, available_until: dia(-1) }
    const pedir = (cabecalhos: Record<string, string> = headersSemCorpo) =>
      renovar(req("POST", `${BASE}/${ID}/renovar`, undefined, cabecalhos as never), context)

    it("a lista de desapegos exige o prazo de pé; a de imóveis não", async () => {
      const itens = mockClient()
      authenticate(itens)
      await listar(req("GET", `${BASE}?tipo=item`))
      expect(itens.orCalls).toEqual([expect.stringContaining(`available_until.gte.${dia(0)}`)])
      const imoveis = mockClient({ listings: [IMOVEL] })
      authenticate(imoveis)
      await listar(req("GET", `${BASE}?tipo=property`))
      expect(imoveis.orCalls).toEqual([])
    })

    it("vencido ganha 15 dias; no meio do prazo a data não muda", async () => {
      const vencido = mockClient({ listing: VENCIDO })
      authenticate(vencido)
      const renovado = await pedir()
      expect(renovado.status).toBe(200)
      expect(await json(renovado)).toEqual({ naListaAte: dia(15), renovado: true })
      expect(vencido.updateCalls).toEqual([{ available_until: dia(15) }])
      expect(vencido.eqCalls).toContainEqual({
        table: "listings",
        column: "owner_user_id",
        value: USER,
      })

      const folgado = mockClient({ listing: { ...MEU_ITEM, available_until: dia(20) } })
      authenticate(folgado)
      expect(await json(await pedir())).toEqual({ naListaAte: dia(20), renovado: false })
      expect(folgado.updateCalls).toEqual([{ available_until: dia(20) }])
    })

    it("anúncio fora do ar é 409 e o de outra pessoa é 404, sem gravar", async () => {
      const vendido = mockClient({ listing: { ...VENCIDO, status: "sold" } })
      authenticate(vendido)
      expect((await pedir()).status).toBe(409)
      expect(vendido.updateCalls).toEqual([])
      const alheio = mockClient({ listing: null })
      authenticate(alheio)
      expect((await pedir()).status).toBe(404)
      expect(alheio.updateCalls).toEqual([])
    })

    it("recusa sem sessão, outra origem e cookie sem o cabeçalho do app", async () => {
      expect((await pedir()).status).toBe(401)
      const mock = mockClient({ listing: VENCIDO })
      authenticate(mock)
      expect((await pedir({ ...headersSemCorpo, origin: "https://fora.invalid" })).status).toBe(403)
      expect((await pedir({ origin: "http://localhost:3000" })).status).toBe(403)
      expect(mock.updateCalls).toEqual([])
    })

    it("conta vetada (42501) é 403 e falha do banco é 503, sem eco", async () => {
      for (const [codigo, status] of [
        ["42501", 403],
        ["XX000", 503],
      ] as const) {
        authenticate(
          mockClient({ listing: VENCIDO, writeError: { code: codigo, message: "segredo" } }),
        )
        const resposta = await pedir()
        expect(resposta.status).toBe(status)
        expect(await resposta.text()).not.toContain("segredo")
      }
    })

    it("ninguém abre conversa por anúncio vencido", async () => {
      const mock = mockClient({ listing: { ...ANUNCIO, available_until: dia(-1) } })
      authenticate(mock)
      const resposta = await interesse(
        req("POST", `${BASE}/${ID}/interesse`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(409)
      expect(await json(resposta)).toMatchObject({ erro: "prazo-terminou" })
      expect(mock.rpcCalls).toEqual([])
    })

    it("reativar um vencido renova o prazo antes; um em dia não mexe na data", async () => {
      const corpo = JSON.stringify({ acao: "reactivate" })
      const vencido = mockClient({ listing: { ...VENCIDO, status: "sold" } })
      authenticate(vencido)
      expect((await situacao(req("POST", `${BASE}/${ID}/situacao`, corpo), context)).status).toBe(
        200,
      )
      expect(vencido.updateCalls).toEqual([{ available_until: dia(15) }])
      const emDia = mockClient({ listing: { ...MEU_ITEM, available_until: dia(9) } })
      authenticate(emDia)
      await situacao(req("POST", `${BASE}/${ID}/situacao`, corpo), context)
      expect(emDia.updateCalls).toEqual([])
    })

    it("só o dono recebe o id das fotos e a última mudança", async () => {
      authenticate(mockClient({ listing: { ...VENCIDO, payment_method: "pix" } }))
      expect((await json(await detalhe(req("GET"), context)))["anuncio"]).toMatchObject({
        naListaAte: dia(-1),
        pagamento: "pix",
        fotosDoDono: [{ id: "photo-1", url: "https://assinada/fotos/1.jpg" }],
        mexidoEm: DATE,
      })
      authenticate(mockClient())
      const alheio = (await json(await detalhe(req("GET"), context)))["anuncio"]
      expect(alheio).not.toHaveProperty("fotosDoDono")
      expect(alheio).not.toHaveProperty("mexidoEm")
    })
  })

  describe("situação (POST)", () => {
    it("traduz a exigência de nível", async () => {
      const mock = mockClient({ rpcError: { code: "42501", message: "level_two_required" } })
      authenticate(mock)
      const resposta = await situacao(
        req("POST", `${BASE}/${ID}/situacao`, '{"acao":"pause"}'),
        context,
      )
      expect(resposta.status).toBe(403)
      expect(await json(resposta)).toEqual({
        erro: "nivel-dois-necessario",
        motivo: "Confirme com seu e-mail funcional ou um documento para usar esta parte.",
        caminhos: ["email-funcional", "documento"],
      })
    })
    it.each(["pause", "reactivate", "close", "sell"])(
      "%s transiciona pela RPC e devolve a situação nova",
      async (acao) => {
        const mock = mockClient({ rpcData: "paused" })
        authenticate(mock)
        const resposta = await situacao(
          req("POST", `${BASE}/${ID}/situacao`, JSON.stringify({ acao })),
          context,
        )
        expect(resposta.status).toBe(200)
        expect(await json(resposta)).toEqual({ status: "paused" })
        expect(mock.rpcCalls).toEqual([
          { name: "transition_listing", args: { p_listing_id: ID, p_action: acao } },
        ])
      },
    )

    it.each([
      ["publish", '{"acao":"publish"}'],
      ["ação ausente", "{}"],
      ["ação não textual", '{"acao":42}'],
    ])("%s é 400 antes da RPC", async (_caso, corpo) => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await situacao(req("POST", `${BASE}/${ID}/situacao`, corpo), context)
      expect(resposta.status).toBe(400)
      expect(await json(resposta)).toEqual({ erro: "dados-invalidos" })
      expect(mock.rpcCalls).toHaveLength(0)
    })

    it("não dono (42501 da RPC) é 403 recusado, sem eco técnico", async () => {
      const mock = mockClient({ rpcError: { code: "42501", message: "only the owner" } })
      authenticate(mock)
      const resposta = await situacao(
        req("POST", `${BASE}/${ID}/situacao`, '{"acao":"pause"}'),
        context,
      )
      expect(resposta.status).toBe(403)
      const corpo = await json(resposta)
      expect(corpo).toEqual({
        erro: "recusado",
        mensagem: "Só quem anunciou pode mudar a situação deste anúncio.",
      })
      expect(JSON.stringify(corpo)).not.toContain("owner")
    })

    it("anúncio inexistente (P0002 da RPC) é 404", async () => {
      const mock = mockClient({ rpcError: { code: "P0002", message: "not found" } })
      authenticate(mock)
      const resposta = await situacao(
        req("POST", `${BASE}/${ID}/situacao`, '{"acao":"pause"}'),
        context,
      )
      expect(resposta.status).toBe(404)
      expect(await json(resposta)).toEqual({ erro: "anuncio-nao-encontrado" })
    })

    it("passagem impossível (22023 da RPC) é 409, não 503", async () => {
      const mock = mockClient({ rpcError: { code: "22023", message: "cannot move" } })
      authenticate(mock)
      const resposta = await situacao(
        req("POST", `${BASE}/${ID}/situacao`, '{"acao":"reactivate"}'),
        context,
      )
      expect(resposta.status).toBe(409)
      expect(await json(resposta)).toMatchObject({ erro: "estado-invalido" })
    })

    it("falha genérica da RPC é 503", async () => {
      const mock = mockClient({ rpcError: { code: "XX000", message: "boom" } })
      authenticate(mock)
      const resposta = await situacao(
        req("POST", `${BASE}/${ID}/situacao`, '{"acao":"pause"}'),
        context,
      )
      expect(resposta.status).toBe(503)
      expect(await json(resposta)).toEqual({ erro: "escrita-indisponivel" })
    })

    it("recusa origem fora da lista antes da RPC", async () => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await situacao(
        req("POST", `${BASE}/${ID}/situacao`, '{"acao":"pause"}', {
          ...headers,
          origin: "https://fora.example",
        }),
        context,
      )
      expect(resposta.status).toBe(403)
      expect(mock.rpcCalls).toHaveLength(0)
    })

    it("id fora do formato é 404, sem consultar o banco", async () => {
      const mock = mockClient()
      authenticate(mock)
      const invalido = { params: Promise.resolve({ id: "nao-e-uuid" }) }
      const resposta = await situacao(
        req("POST", `${BASE}/nao-e-uuid/situacao`, '{"acao":"pause"}'),
        invalido,
      )
      expect(resposta.status).toBe(404)
      expect(mock.rpcCalls).toHaveLength(0)
    })
  })

  describe("o marcador na lista (flag salvo)", () => {
    it("diz salvo e não salvo pelo que a própria tabela devolve", async () => {
      const comSalvo = mockClient({ saves: [{ listing_id: ID }] })
      authenticate(comSalvo)
      const corpo = await json(await listar(req("GET", `${BASE}?tipo=item`)))
      expect((corpo["anuncios"] as Record<string, unknown>[])[0]).toMatchObject({ salvo: true })

      const semSalvo = mockClient()
      authenticate(semSalvo)
      const outro = await json(await listar(req("GET", `${BASE}?tipo=item`)))
      expect((outro["anuncios"] as Record<string, unknown>[])[0]).toMatchObject({ salvo: false })
    })

    it("lê os salvos uma vez por página, com os ids da página (sem N+1)", async () => {
      const mock = mockClient({ listings: [ANUNCIO, IMOVEL] })
      authenticate(mock)
      await listar(req("GET", `${BASE}?tipo=item`))
      expect(mock.from.mock.calls.filter(([tabela]) => tabela === "listing_saves")).toHaveLength(1)
      expect(mock.inCalls).toContainEqual({
        table: "listing_saves",
        column: "listing_id",
        values: [ANUNCIO.id, IMOVEL.id],
      })
    })

    it("falha ao ler os salvos é 503, nunca marcador falso", async () => {
      const mock = mockClient({ errorTable: "listing_saves" })
      authenticate(mock)
      const resposta = await listar(req("GET", `${BASE}?tipo=item`))
      expect(resposta.status).toBe(503)
      expect(await json(resposta)).toEqual({ erro: "leitura-indisponivel" })
    })
  })

  describe("salvo (POST/DELETE)", () => {
    it("grava com o usuário da SESSÃO e o anúncio do caminho", async () => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await salvar(
        req("POST", `${BASE}/${ID}/salvo`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(200)
      expect(await json(resposta)).toEqual({ salvo: true })
      expect(mock.insertCalls).toEqual([
        { table: "listing_saves", payload: { listing_id: ID, user_id: USER } },
      ])
    })

    it("salvar duas vezes é o mesmo estado (23505 vira 200)", async () => {
      const mock = mockClient({ insertError: { code: "23505", message: "duplicate key" } })
      authenticate(mock)
      const resposta = await salvar(
        req("POST", `${BASE}/${ID}/salvo`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(200)
      expect(await json(resposta)).toEqual({ salvo: true })
    })

    it("anúncio invisível sob RLS é 404, sem gravar", async () => {
      const mock = mockClient({ listing: null })
      authenticate(mock)
      const resposta = await salvar(
        req("POST", `${BASE}/${ID}/salvo`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(404)
      expect(await json(resposta)).toEqual({ erro: "anuncio-nao-encontrado" })
      expect(mock.insertCalls).toHaveLength(0)
    })

    it("id fora do formato é 404, sem consultar o banco", async () => {
      const mock = mockClient()
      authenticate(mock)
      const invalido = { params: Promise.resolve({ id: "nao-e-uuid" }) }
      const resposta = await salvar(
        req("POST", `${BASE}/nao-e-uuid/salvo`, undefined, headersSemCorpo),
        invalido,
      )
      expect(resposta.status).toBe(404)
      expect(mock.from).not.toHaveBeenCalled()
    })

    it("recusa de RLS no insert é 403 recusado, sem eco do Postgres", async () => {
      const mock = mockClient({ insertError: { code: "42501", message: "new row violates rls" } })
      authenticate(mock)
      const resposta = await salvar(
        req("POST", `${BASE}/${ID}/salvo`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(403)
      const corpo = await json(resposta)
      expect(corpo).toEqual({
        erro: "recusado",
        mensagem: "Sua conta não pode salvar este anúncio.",
      })
      expect(JSON.stringify(corpo)).not.toContain("rls")
    })

    it("falha do insert é 503 sem eco, nunca 'salvo' fingido", async () => {
      const mock = mockClient({ insertError: { code: "XX000", message: "boom" } })
      authenticate(mock)
      const resposta = await salvar(
        req("POST", `${BASE}/${ID}/salvo`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(503)
      expect(await json(resposta)).toEqual({ erro: "escrita-indisponivel" })
    })

    it("falha de leitura do anúncio é 503 antes de gravar", async () => {
      const mock = mockClient({ errorTable: "listings" })
      authenticate(mock)
      const resposta = await salvar(
        req("POST", `${BASE}/${ID}/salvo`, undefined, headersSemCorpo),
        context,
      )
      expect(resposta.status).toBe(503)
      expect(mock.insertCalls).toHaveLength(0)
    })

    it("a escrita recusa origem fora da lista e cookie sem o cabeçalho do app", async () => {
      const origem = mockClient()
      authenticate(origem)
      const fora = await salvar(
        req("POST", `${BASE}/${ID}/salvo`, undefined, {
          ...headers,
          origin: "https://fora.example",
        }),
        context,
      )
      expect(fora.status).toBe(403)
      expect(origem.from).not.toHaveBeenCalled()

      const cabecalho = mockClient()
      authenticate(cabecalho)
      const semApp = await salvar(
        req("POST", `${BASE}/${ID}/salvo`, undefined, { origin: "http://localhost:3000" }),
        context,
      )
      expect(semApp.status).toBe(403)
      expect(cabecalho.from).not.toHaveBeenCalled()
    })

    it("dessalvar apaga só a linha da sessão para aquele anúncio", async () => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await dessalvar(req("DELETE", `${BASE}/${ID}/salvo`), context)
      expect(resposta.status).toBe(200)
      expect(await json(resposta)).toEqual({ salvo: false })
      expect(mock.deleteCalls).toEqual([{ table: "listing_saves" }])
      // O filtro leva a sessão: o salvamento de outra pessoa nunca é apagado daqui.
      expect(mock.eqCalls).toContainEqual({
        table: "listing_saves",
        column: "user_id",
        value: USER,
      })
      expect(mock.eqCalls).toContainEqual({
        table: "listing_saves",
        column: "listing_id",
        value: ID,
      })
    })

    it("dessalvar o que não estava salvo é 404, no molde de bloqueados", async () => {
      const mock = mockClient({ deleteRows: [] })
      authenticate(mock)
      const resposta = await dessalvar(req("DELETE", `${BASE}/${ID}/salvo`), context)
      expect(resposta.status).toBe(404)
      expect(await json(resposta)).toEqual({ erro: "salvo-nao-encontrado" })
    })

    it("falha ao apagar é 503 sem eco", async () => {
      const mock = mockClient({ deleteError: { code: "XX000", message: "boom" } })
      authenticate(mock)
      const resposta = await dessalvar(req("DELETE", `${BASE}/${ID}/salvo`), context)
      expect(resposta.status).toBe(503)
      expect(await json(resposta)).toEqual({ erro: "escrita-indisponivel" })
    })

    it("o DELETE também recusa origem fora da lista", async () => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await dessalvar(
        req("DELETE", `${BASE}/${ID}/salvo`, undefined, {
          ...headersSemCorpo,
          origin: "https://fora.example",
        }),
        context,
      )
      expect(resposta.status).toBe(403)
      expect(mock.from).not.toHaveBeenCalled()
    })
  })

  describe("lista de salvos (GET /api/app/mercado/salvos)", () => {
    it.each([
      ["sem tipo", "?"],
      ["tipo inválido", "?tipo=servico"],
      ["limite zero", "?tipo=item&limite=0"],
      ["limite acima do teto", "?tipo=item&limite=51"],
      ["cursor malformado", `?tipo=item&depois=${encodeURIComponent("invalido")}`],
      ["cursor sem instante", `?tipo=item&depois=${encodeURIComponent(`|${ID}`)}`],
    ])("query inválida (%s) é 400 sem consultar o banco", async (_label, query) => {
      const mock = mockClient()
      authenticate(mock)
      const resposta = await listarSalvos(req("GET", `${BASE}/salvos${query}`))
      expect(resposta.status).toBe(400)
      expect(mock.from).not.toHaveBeenCalled()
    })

    it("devolve os anúncios na ordem do salvamento, com foto assinada e salvo", async () => {
      const mock = mockClient({
        saves: [
          { listing_id: IMOVEL.id, created_at: "2026-12-02T10:00:00.000Z" },
          { listing_id: ID, created_at: DATE },
        ],
        listings: [ANUNCIO, IMOVEL],
      })
      authenticate(mock)
      const corpo = await json(await listarSalvos(req("GET", `${BASE}/salvos?tipo=item`)))
      expect((corpo["anuncios"] as Record<string, unknown>[]).map((item) => item["id"])).toEqual([
        IMOVEL.id,
        ID,
      ])
      expect((corpo["anuncios"] as Record<string, unknown>[])[0]).toMatchObject({
        salvo: true,
        foto: "https://assinada/fotos/1.jpg",
      })
      expect(corpo["proximo"]).toBeNull()
      // A aba pedida vai para o banco; a visibilidade é a da RLS da tabela.
      expect(mock.eqCalls).toContainEqual({
        table: "listings",
        column: "kind",
        value: "item",
      })
    })

    it("ordena pelo salvamento mais recente e pagina pelo cursor composto", async () => {
      const mock = mockClient({
        saves: [{ listing_id: ID, created_at: DATE }],
        listings: [ANUNCIO],
      })
      authenticate(mock)
      await listarSalvos(
        req(
          "GET",
          `${BASE}/salvos?tipo=item&limite=1&depois=${encodeURIComponent(`${DATE}|${ID}`)}`,
        ),
      )
      expect(mock.orderCalls[0]).toEqual({ column: "created_at", ascending: false })
      expect(mock.orCalls[0]).toBe(
        `created_at.lt."${DATE}",and(created_at.eq."${DATE}",listing_id.lt.${ID})`,
      )
    })

    it("página cheia devolve o cursor do último salvamento", async () => {
      const mock = mockClient({
        saves: [{ listing_id: ID, created_at: DATE }],
        listings: [ANUNCIO],
      })
      authenticate(mock)
      const corpo = await json(await listarSalvos(req("GET", `${BASE}/salvos?tipo=item&limite=1`)))
      expect(corpo["proximo"]).toBe(`${DATE}|${ID}`)
    })

    it("anúncio que saiu do ar não vira item de tela, e não é erro", async () => {
      const mock = mockClient({
        saves: [{ listing_id: ID, created_at: DATE }],
        listings: [],
      })
      authenticate(mock)
      const resposta = await listarSalvos(req("GET", `${BASE}/salvos?tipo=item`))
      expect(resposta.status).toBe(200)
      expect(await json(resposta)).toEqual({ anuncios: [], proximo: null })
    })

    it("sem nenhum salvo devolve lista vazia sem consultar anúncio", async () => {
      const mock = mockClient({ saves: [] })
      authenticate(mock)
      const resposta = await listarSalvos(req("GET", `${BASE}/salvos?tipo=property`))
      expect(await json(resposta)).toEqual({ anuncios: [], proximo: null })
      expect(mock.from.mock.calls.filter(([tabela]) => tabela === "listings")).toHaveLength(0)
    })

    it("falha de leitura é 503, nunca lista vazia", async () => {
      const mock = mockClient({ errorTable: "listing_saves" })
      authenticate(mock)
      const resposta = await listarSalvos(req("GET", `${BASE}/salvos?tipo=item`))
      expect(resposta.status).toBe(503)
      expect(await json(resposta)).toEqual({ erro: "leitura-indisponivel" })
    })
  })
})

it.each([false, true])(
  "edição com foto bloqueia nível ou falha de leitura: %s",
  async (erroNivel) => {
    const mock = mockClient({ listing: MEU_ITEM, nivel: 1, erroNivel })
    authenticate(mock)
    const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO_FOTO), context)
    expect(resposta.status).toBe(erroNivel ? 503 : 403)
    expect(await resposta.json()).toEqual(
      erroNivel
        ? { erro: "escrita-indisponivel" }
        : {
            erro: "nivel-dois-necessario",
            motivo: "Confirme com seu e-mail funcional ou um documento para usar esta parte.",
            caminhos: ["email-funcional", "documento"],
          },
    )
    expect(fotoMock).not.toHaveBeenCalled()
  },
)

it("edição sem foto não consulta nível", async () => {
  const mock = mockClient({ listing: MEU_ITEM, nivel: 1 })
  authenticate(mock)
  const resposta = await editar(req("PATCH", `${BASE}/${ID}`, EDICAO), context)
  expect(resposta.status).toBe(200)
  expect(mock.rpcCalls.some(({ name }) => name === "my_access_level")).toBe(false)
})
