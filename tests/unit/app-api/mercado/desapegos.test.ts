import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// F06 — desapegos: filtros no servidor (categoria, condição, só doação, faixa
// zero), retirada e prazo na criação/edição/detalhe/meus, e os limites de
// contato, endereço e nível.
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
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => ({
    storage: { from: () => ({ remove: vi.fn() }) },
  }),
}))

import type { AnuncioBruto } from "web/app/api/app/mercado/_comum"
import { PATCH as editar } from "web/app/api/app/mercado/[id]/_editar"
import { GET as detalhe } from "web/app/api/app/mercado/[id]/route"
import { GET as meus } from "web/app/api/app/mercado/meus/route"
import { POST as anunciar, GET as listar } from "web/app/api/app/mercado/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const BASE = "http://localhost:3000/api/app/mercado"
const ID = "10000000-0000-4000-8000-000000000001"
const ID_B = "10000000-0000-4000-8000-000000000002"
const ID_C = "10000000-0000-4000-8000-000000000003"
const ID_D = "10000000-0000-4000-8000-000000000004"
const OWNER = "10000000-0000-4000-8000-000000000020"
const USER = "10000000-0000-4000-8000-000000000010"
const DATE = "2026-12-01T12:00:00.000Z"
const CIDADE = "00000000-0000-4000-8000-0000000000aa"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}
const context = { params: Promise.resolve({ id: ID }) }

function item(over: Partial<AnuncioBruto> & Record<string, unknown> = {}): AnuncioBruto {
  return {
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
    localities: { city_name: "Manaus" },
    property_details: null,
    listing_photos: [],
    ...over,
  } as AnuncioBruto
}

const MESA_DOACAO = item({
  id: ID,
  title: "Mesa de jantar",
  category: "casa_moveis",
  condition: "used",
  price_cents: 0,
})
const MESA_PAGA = item({
  id: ID_B,
  title: "Mesa de escritório",
  category: "casa_moveis",
  condition: "used",
  price_cents: 15000,
})
const ELETRONICO_DOACAO = item({
  id: ID_C,
  title: "Mesa elétrica",
  category: "eletronicos",
  condition: "used",
  price_cents: 0,
})
const MESA_NOVA = item({
  id: ID_D,
  title: "Mesa nova",
  category: "casa_moveis",
  condition: "new",
  price_cents: 0,
})

type Opcoes = {
  linhas?: AnuncioBruto[]
  unica?: (AnuncioBruto & Record<string, unknown>) | null
  perfil?: Record<string, unknown> | null
  locais?: Array<{ listing_id: string; cep: string | null; localizacao_publica: string | null }>
  nivel?: number
}

function mockClient(options: Opcoes = {}) {
  const calls = {
    eq: [] as Array<{ table: string; column: string; value: unknown }>,
    in: [] as Array<{ table: string; column: string; values: readonly unknown[] }>,
    gte: [] as Array<{ column: string; value: unknown }>,
    lte: [] as Array<{ column: string; value: unknown }>,
    ilike: [] as Array<{ column: string; value: unknown }>,
    or: [] as string[],
    not: [] as string[],
    order: [] as Array<{ column: string; ascending: boolean }>,
    select: [] as Array<{ table: string; columns: string }>,
    update: [] as Array<Record<string, unknown>>,
    insert: [] as Array<Record<string, unknown>>,
    rpc: [] as Array<{ name: string; args?: Record<string, unknown> }>,
  }

  const from = vi.fn((table: string) => {
    let operacao: "insert" | "update" | null = null
    const eq: Array<[string, unknown]> = []
    const ins: Array<[string, readonly unknown[]]> = []
    const gte: Array<[string, unknown]> = []
    const lte: Array<[string, unknown]> = []
    const ilike: Array<[string, unknown]> = []
    const query: Record<string, unknown> = {}
    query["select"] = (columns?: string) => {
      calls.select.push({ table, columns: columns ?? "" })
      return query
    }
    query["update"] = (payload: Record<string, unknown>) => {
      operacao = "update"
      calls.update.push(payload)
      return query
    }
    query["insert"] = (payload: Record<string, unknown>) => {
      operacao = "insert"
      calls.insert.push(payload)
      return query
    }
    query["eq"] = (column: string, value: unknown) => {
      calls.eq.push({ table, column, value })
      eq.push([column, value])
      return query
    }
    query["in"] = (column: string, values: readonly unknown[]) => {
      calls.in.push({ table, column, values })
      ins.push([column, values])
      return query
    }
    query["gte"] = (column: string, value: unknown) => {
      calls.gte.push({ column, value })
      gte.push([column, value])
      return query
    }
    query["lte"] = (column: string, value: unknown) => {
      calls.lte.push({ column, value })
      lte.push([column, value])
      return query
    }
    query["ilike"] = (column: string, value: unknown) => {
      calls.ilike.push({ column, value })
      ilike.push([column, value])
      return query
    }
    query["or"] = (filtro: string) => {
      calls.or.push(filtro)
      return query
    }
    query["not"] = (column: string) => {
      calls.not.push(column)
      return query
    }
    query["order"] = (column: string, opts?: { ascending?: boolean }) => {
      calls.order.push({ column, ascending: opts?.ascending ?? true })
      return query
    }
    query["limit"] = () => query

    const linhaUnica = () => {
      if (table === "locality_memberships") {
        return {
          data: { locality_id: CIDADE, localities: { city_name: "Manaus" } },
          error: null,
        }
      }
      if (table === "profiles") {
        return {
          data: options.perfil === undefined ? { display_name: "Maria" } : options.perfil,
          error: null,
        }
      }
      if (table === "listing_saves") return { data: null, error: null }
      if (table === "listings") {
        if (operacao !== null) return { data: { id: ID }, error: null }
        return { data: options.unica ?? null, error: null }
      }
      return { data: null, error: null }
    }

    const listarLinhas = () => {
      if (table === "listing_saves") return { data: [], error: null }
      if (table !== "listings") return { data: null, error: null }
      if (operacao !== null) return { data: [{ id: ID }], error: null }
      let linhas = [...(options.linhas ?? [])]
      for (const [coluna, valor] of eq) {
        if (
          coluna === "category" ||
          coluna === "condition" ||
          coluna === "price_cents" ||
          coluna === "owner_user_id"
        ) {
          linhas = linhas.filter((linha) => (linha as Record<string, unknown>)[coluna] === valor)
        }
      }
      for (const [coluna, valores] of ins) {
        if (coluna === "category" || coluna === "condition") {
          linhas = linhas.filter((linha) =>
            valores.includes((linha as Record<string, unknown>)[coluna]),
          )
        }
      }
      for (const [coluna, valor] of gte) {
        if (coluna === "price_cents") {
          linhas = linhas.filter(
            (linha) =>
              linha.price_cents !== null && typeof valor === "number" && linha.price_cents >= valor,
          )
        }
      }
      for (const [coluna, valor] of lte) {
        if (coluna === "price_cents") {
          linhas = linhas.filter(
            (linha) =>
              linha.price_cents !== null && typeof valor === "number" && linha.price_cents <= valor,
          )
        }
      }
      for (const [coluna, valor] of ilike) {
        if (coluna === "title" || coluna === "neighborhood") {
          const termo = String(valor).replaceAll("%", "").toLowerCase()
          linhas = linhas.filter((linha) =>
            String((linha as Record<string, unknown>)[coluna] ?? "")
              .toLowerCase()
              .includes(termo),
          )
        }
      }
      return { data: linhas, error: null }
    }

    query["maybeSingle"] = async () => linhaUnica()
    query["single"] = async () => linhaUnica()
    // biome-ignore lint/suspicious/noThenProperty: reproduz o builder fluente do PostgREST
    Object.defineProperty(query, "then", {
      value: (resolve: (value: unknown) => unknown) => Promise.resolve(resolve(listarLinhas())),
    })
    return query
  })

  const rpc = vi.fn(async (name: string, args?: Record<string, unknown>) => {
    calls.rpc.push({ name, args })
    if (name === "my_access_level") return { data: options.nivel ?? 2, error: null }
    if (name === "read_listing_address")
      return { data: options.unica?.address ?? null, error: null }
    if (name === "get_listing_location") return { data: options.locais ?? [], error: null }
    if (name === "transition_listing") return { data: "active", error: null }
    return { data: null, error: null }
  })

  const storage = {
    from: () => ({
      createSignedUrls: async (paths: string[]) => ({
        data: paths.map((path) => ({ path, signedUrl: `https://assinada/${path}`, error: null })),
        error: null,
      }),
    }),
  }

  return { client: { from, rpc, storage } as never, from, calls }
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

function req(method: string, url = BASE, body?: string) {
  return new NextRequest(url, {
    method,
    headers,
    ...(body === undefined ? {} : { body }),
  })
}

async function json(response: Response) {
  return (await response.json()) as Record<string, unknown>
}

const EDICAO = {
  titulo: "Mesa de jantar",
  bairro: "Centro",
  preco: "450",
  descricao: "Mesa em bom estado, sem riscos.",
  categoria: "casa_moveis",
  condicao: "used",
}

describe("listagem de desapegos: filtros no servidor", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("combina categoria, condição, doação, busca, bairro e faixa sem olhar só a página", async () => {
    const mock = mockClient({
      linhas: [MESA_DOACAO, MESA_PAGA, ELETRONICO_DOACAO, MESA_NOVA],
    })
    authenticate(mock)
    const corpo = await json(
      await listar(
        req(
          "GET",
          `${BASE}?tipo=item&q=mesa&bairro=centro&categoria=casa_moveis&condicao=used&doacao=1&preco_min=0&preco_max=0`,
        ),
      ),
    )
    expect((corpo["anuncios"] as Record<string, unknown>[]).map((a) => a["id"])).toEqual([ID])
    expect(mock.calls.in).toContainEqual({
      table: "listings",
      column: "category",
      values: ["casa_moveis"],
    })
    expect(mock.calls.in).toContainEqual({
      table: "listings",
      column: "condition",
      values: ["used"],
    })
    expect(mock.calls.eq).toContainEqual({
      table: "listings",
      column: "price_cents",
      value: 0,
    })
    expect(mock.calls.gte).toContainEqual({ column: "price_cents", value: 0 })
    expect(mock.calls.lte).toContainEqual({ column: "price_cents", value: 0 })
    expect(mock.calls.ilike).toEqual([
      { column: "title", value: "%mesa%" },
      { column: "neighborhood", value: "%centro%" },
    ])
  })

  it("aceita mais de uma categoria e condição somando com OU", async () => {
    const mock = mockClient({
      linhas: [MESA_DOACAO, MESA_PAGA, ELETRONICO_DOACAO, MESA_NOVA],
    })
    authenticate(mock)
    const corpo = await json(
      await listar(
        req(
          "GET",
          `${BASE}?tipo=item&categoria=casa_moveis&categoria=eletronicos&condicao=new&condicao=used`,
        ),
      ),
    )
    expect(mock.calls.in).toContainEqual({
      table: "listings",
      column: "category",
      values: ["casa_moveis", "eletronicos"],
    })
    expect(mock.calls.in).toContainEqual({
      table: "listings",
      column: "condition",
      values: ["new", "used"],
    })
    expect((corpo["anuncios"] as Record<string, unknown>[]).map((a) => a["id"])).toHaveLength(4)
  })

  it("preco_max=0 não se perde: é o teto que devolve só doação", async () => {
    const mock = mockClient({ linhas: [MESA_DOACAO, MESA_PAGA] })
    authenticate(mock)
    const corpo = await json(await listar(req("GET", `${BASE}?tipo=item&preco_max=0`)))
    expect(mock.calls.lte).toContainEqual({ column: "price_cents", value: 0 })
    expect((corpo["anuncios"] as Record<string, unknown>[]).map((a) => a["id"])).toEqual([ID])
  })

  it("os filtros novos combinam com o cursor de preço, sem perder o restante", async () => {
    const mock = mockClient({ linhas: [] })
    authenticate(mock)
    await listar(
      req(
        "GET",
        `${BASE}?tipo=item&categoria=casa_moveis&condicao=used&doacao=1&ordem=price_asc&depois=${encodeURIComponent(`0|${ID}`)}`,
      ),
    )
    expect(mock.calls.in).toContainEqual({
      table: "listings",
      column: "category",
      values: ["casa_moveis"],
    })
    expect(mock.calls.in).toContainEqual({
      table: "listings",
      column: "condition",
      values: ["used"],
    })
    expect(mock.calls.eq).toContainEqual({
      table: "listings",
      column: "price_cents",
      value: 0,
    })
    expect(mock.calls.not).toContain("price_cents")
    expect(mock.calls.or[0]).toBe(`price_cents.gt.0,and(price_cents.eq.0,id.lt.${ID})`)
  })

  it("os filtros novos combinam com o cursor de data", async () => {
    const mock = mockClient({ linhas: [] })
    authenticate(mock)
    await listar(
      req(
        "GET",
        `${BASE}?tipo=item&categoria=casa_moveis&condicao=used&depois=${encodeURIComponent(`${DATE}|${ID}`)}`,
      ),
    )
    expect(mock.calls.in).toContainEqual({
      table: "listings",
      column: "category",
      values: ["casa_moveis"],
    })
    expect(mock.calls.or[0]).toBe(
      `created_at.lt."${DATE}",and(created_at.eq."${DATE}",id.lt.${ID})`,
    )
  })

  it.each([
    ["categoria fora do catálogo", "?tipo=item&categoria=inexistente"],
    ["categoria vazia", "?tipo=item&categoria="],
    ["condição fora do enum", "?tipo=item&condicao=used_good"],
    ["condição vazia", "?tipo=item&condicao="],
    ["doação com valor diferente de 1", "?tipo=item&doacao=0"],
    ["doação textual", "?tipo=item&doacao=true"],
    ["categoria na aba de imóvel", "?tipo=property&categoria=casa_moveis"],
    ["condição na aba de imóvel", "?tipo=property&condicao=used"],
    ["doação na aba de imóvel", "?tipo=property&doacao=1"],
  ])("query inválida (%s) é 400 sem consultar o banco", async (_label, query) => {
    const mock = mockClient()
    authenticate(mock)
    const resposta = await listar(req("GET", `${BASE}${query}`))
    expect(resposta.status).toBe(400)
    expect(mock.from).not.toHaveBeenCalled()
  })
})

describe("detalhe do desapego", () => {
  beforeEach(() => vi.clearAllMocks())

  it("devolve a retirada e o prazo do anúncio", async () => {
    const mock = mockClient({
      unica: item({ pickup_note: "Na portaria", available_until: "2027-01-15" }),
    })
    authenticate(mock)
    const corpo = await json(await detalhe(req("GET"), context))
    expect(corpo["anuncio"]).toMatchObject({
      retirada: "Na portaria",
      disponivelAte: "2027-01-15",
    })
  })

  it("sem retirada nem prazo devolve null, nunca inventado", async () => {
    const mock = mockClient({ unica: item({ pickup_note: null, available_until: null }) })
    authenticate(mock)
    const corpo = await json(await detalhe(req("GET"), context))
    expect(corpo["anuncio"]).toMatchObject({ retirada: null, disponivelAte: null })
  })

  it("não expõe telefone, e-mail nem Força/OM do dono", async () => {
    const mock = mockClient({
      unica: item({
        owner_user_id: OWNER,
        owner_email: "dono@example.invalid",
        forca: "FAB",
        om: "COMAR",
      }),
      perfil: {
        display_name: "Maria",
        email: "maria@example.invalid",
        phone: "92999990000",
        forca: "FAB",
        om: "1º COMAR",
      },
    })
    authenticate(mock)
    const corpo = await json(await detalhe(req("GET"), context))
    expect(corpo["anuncio"]).toMatchObject({ donoNome: "Maria" })
    const texto = JSON.stringify(corpo)
    expect(texto).not.toMatch(/maria@|92999990000|dono@|FAB|COMAR/)
    expect(texto).not.toMatch(/"forca"|"om"|"email"|"phone"|"telefone"/)
  })
})

describe("meus anúncios", () => {
  beforeEach(() => vi.clearAllMocks())

  it("devolve retirada e prazo de cada anúncio do dono", async () => {
    const mock = mockClient({
      linhas: [
        item({
          owner_user_id: USER,
          pickup_note: "Em casa",
          available_until: "2027-01-15",
        }),
      ],
      locais: [{ listing_id: ID, cep: "69000000", localizacao_publica: null }],
    })
    authenticate(mock)
    const resposta = await meus(req("GET", `${BASE}/meus`))
    expect(resposta.status).toBe(200)
    const corpo = await json(resposta)
    expect(corpo["anuncios"]).toEqual([
      expect.objectContaining({
        retirada: "Em casa",
        disponivelAte: "2027-01-15",
        cep: "69000000",
      }),
    ])
  })

  it("encerrado com sell e preço zero sai como sold; doado é leitura do cliente", async () => {
    const mock = mockClient({
      linhas: [item({ owner_user_id: USER, status: "sold", price_cents: 0 })],
    })
    authenticate(mock)
    const corpo = await json(await meus(req("GET", `${BASE}/meus`)))
    expect(corpo["anuncios"]).toEqual([expect.objectContaining({ status: "sold", precoCents: 0 })])
    expect((corpo["anuncios"] as Record<string, unknown>[])[0]).not.toHaveProperty("doado")
  })
})

describe("editar desapego: retirada e prazo", () => {
  beforeEach(() => vi.clearAllMocks())

  const MEU = item({ owner_user_id: USER })

  it("grava retirada normalizada e prazo na edição do dono", async () => {
    const mock = mockClient({ unica: MEU })
    authenticate(mock)
    const resposta = await editar(
      req(
        "PATCH",
        `${BASE}/${ID}`,
        JSON.stringify({ ...EDICAO, retirada: "  Na portaria  ", disponivelAte: "2027-01-15" }),
      ),
      context,
    )
    expect(resposta.status).toBe(200)
    expect(mock.calls.update[0]).toMatchObject({
      pickup_note: "Na portaria",
      available_until: "2027-01-15",
    })
  })

  it("sem os campos no corpo preserva o que estava gravado", async () => {
    const mock = mockClient({ unica: MEU })
    authenticate(mock)
    const resposta = await editar(req("PATCH", `${BASE}/${ID}`, JSON.stringify(EDICAO)), context)
    expect(resposta.status).toBe(200)
    expect(mock.calls.update[0]).not.toHaveProperty("pickup_note")
    expect(mock.calls.update[0]).not.toHaveProperty("available_until")
  })

  it("vazio apaga retirada e prazo, sem confundir com ausência", async () => {
    const mock = mockClient({ unica: MEU })
    authenticate(mock)
    const resposta = await editar(
      req(
        "PATCH",
        `${BASE}/${ID}`,
        JSON.stringify({ ...EDICAO, retirada: "   ", disponivelAte: "" }),
      ),
      context,
    )
    expect(resposta.status).toBe(200)
    expect(mock.calls.update[0]).toMatchObject({
      pickup_note: null,
      available_until: null,
    })
  })

  it.each([
    ["retirada acima de 120 caracteres", { retirada: "a".repeat(121) }, "retirada"],
    ["retirada que não é texto", { retirada: 42 }, "retirada"],
    ["prazo fora do formato AAAA-MM-DD", { disponivelAte: "15/01/2027" }, "disponivelAte"],
    ["prazo com dia inexistente", { disponivelAte: "2026-02-30" }, "disponivelAte"],
    ["prazo que não é texto", { disponivelAte: 20270115 }, "disponivelAte"],
  ])("%s é 400 com o campo, sem gravar", async (_caso, extra, campo) => {
    const mock = mockClient({ unica: MEU })
    authenticate(mock)
    const resposta = await editar(
      req("PATCH", `${BASE}/${ID}`, JSON.stringify({ ...EDICAO, ...extra })),
      context,
    )
    expect(resposta.status).toBe(400)
    expect(await json(resposta)).toMatchObject({ erro: "dados-invalidos", campo })
    expect(mock.calls.update).toHaveLength(0)
  })

  it("outro dono (invisível sob RLS) é 404 sem gravar", async () => {
    const mock = mockClient({ unica: null })
    authenticate(mock)
    const resposta = await editar(
      req(
        "PATCH",
        `${BASE}/${ID}`,
        JSON.stringify({ ...EDICAO, retirada: "Na portaria", disponivelAte: "2027-01-15" }),
      ),
      context,
    )
    expect(resposta.status).toBe(404)
    expect(await json(resposta)).toEqual({ erro: "anuncio-nao-encontrado" })
    expect(mock.calls.update).toHaveLength(0)
  })

  it("editar foto continua exigindo nível 2; texto livre continua sem consultar nível", async () => {
    const semFoto = mockClient({ unica: MEU, nivel: 1 })
    authenticate(semFoto)
    expect(
      (
        await editar(
          req("PATCH", `${BASE}/${ID}`, JSON.stringify({ ...EDICAO, retirada: "Na portaria" })),
          context,
        )
      ).status,
    ).toBe(200)
    expect(semFoto.calls.rpc.some(({ name }) => name === "my_access_level")).toBe(false)

    const comFoto = mockClient({ unica: MEU, nivel: 1 })
    authenticate(comFoto)
    const resposta = await editar(
      req(
        "PATCH",
        `${BASE}/${ID}`,
        JSON.stringify({
          ...EDICAO,
          foto: { tipo: "image/png", conteudo: "aGVsbG8=" },
        }),
      ),
      context,
    )
    expect(resposta.status).toBe(403)
    expect(await json(resposta)).toMatchObject({ erro: "nivel-dois-necessario" })
    expect(comFoto.calls.update).toHaveLength(0)
  })
})

describe("criar desapego: retirada e prazo", () => {
  beforeEach(() => vi.clearAllMocks())

  const CORPO = {
    chave: ID,
    titulo: "Mesa de jantar",
    bairro: "Centro",
    preco: "450",
    descricao: "Mesa em bom estado, sem riscos.",
    categoria: "casa_moveis",
    condicao: "used",
    foto: null,
  }

  it("grava retirada e prazo no anúncio novo e publica", async () => {
    const mock = mockClient({ unica: null })
    authenticate(mock)
    const resposta = await anunciar(
      req(
        "POST",
        BASE,
        JSON.stringify({ ...CORPO, retirada: "Na portaria", disponivelAte: "2027-01-15" }),
      ),
    )
    expect(resposta.status).toBe(201)
    expect(mock.calls.insert[0]).toMatchObject({
      kind: "item",
      status: "draft",
      pickup_note: "Na portaria",
      available_until: "2027-01-15",
    })
    expect(mock.calls.rpc).toContainEqual({
      name: "transition_listing",
      args: { p_listing_id: ID, p_action: "publish" },
    })
  })

  it("repetir a chave de anúncio já ativo devolve o mesmo id marcado como repetição, sem regravar", async () => {
    const mock = mockClient({
      unica: item({
        id: ID,
        owner_user_id: USER,
        locality_id: CIDADE,
        kind: "item",
        status: "active",
      }),
    })
    authenticate(mock)
    const resposta = await anunciar(
      req(
        "POST",
        BASE,
        JSON.stringify({ ...CORPO, titulo: "Título novo que não pode sobrescrever" }),
      ),
    )
    expect(resposta.status).toBe(200)
    expect(await json(resposta)).toEqual({ anuncio: { id: ID }, jaExistia: true })
    expect(mock.calls.insert).toHaveLength(0)
    expect(mock.calls.update).toHaveLength(0)
  })

  it("sem retirada, sem prazo ou vazios grava null, não inventa dado", async () => {
    const semCampos = mockClient({ unica: null })
    authenticate(semCampos)
    expect((await anunciar(req("POST", BASE, JSON.stringify(CORPO)))).status).toBe(201)
    expect(semCampos.calls.insert[0]).toMatchObject({
      pickup_note: null,
      available_until: null,
    })

    const vazios = mockClient({ unica: null })
    authenticate(vazios)
    expect(
      (
        await anunciar(
          req("POST", BASE, JSON.stringify({ ...CORPO, retirada: "  ", disponivelAte: "" })),
        )
      ).status,
    ).toBe(201)
    expect(vazios.calls.insert[0]).toMatchObject({
      pickup_note: null,
      available_until: null,
    })
  })

  it.each([
    ["retirada acima de 120 caracteres", { retirada: "a".repeat(121) }, "retirada"],
    ["prazo com dia inexistente", { disponivelAte: "2026-02-30" }, "disponivelAte"],
    ["prazo fora do formato", { disponivelAte: "31-12-2027" }, "disponivelAte"],
  ])("%s é 400 sem criar anúncio", async (_caso, extra, campo) => {
    const mock = mockClient({ unica: null })
    authenticate(mock)
    const resposta = await anunciar(req("POST", BASE, JSON.stringify({ ...CORPO, ...extra })))
    expect(resposta.status).toBe(400)
    expect(await json(resposta)).toMatchObject({ erro: "dados-invalidos", campo })
    expect(mock.calls.insert).toHaveLength(0)
  })

  it("nível insuficiente recusa a criação antes de gravar", async () => {
    const mock = mockClient({ unica: null, nivel: 1 })
    authenticate(mock)
    const resposta = await anunciar(
      req(
        "POST",
        BASE,
        JSON.stringify({ ...CORPO, retirada: "Na portaria", disponivelAte: "2027-01-15" }),
      ),
    )
    expect(resposta.status).toBe(403)
    expect(await json(resposta)).toMatchObject({ erro: "nivel-dois-necessario" })
    expect(mock.calls.insert).toHaveLength(0)
  })
})
