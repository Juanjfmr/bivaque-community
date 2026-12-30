import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// V1-005 — a Mudança na rota: mês previsto MM/AAAA (validado antes do banco), CEP obrigatório,
// endereço pela escolha exato/aproximado, coleção filtrada por mês e nenhum dia em lugar nenhum.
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

const servico = vi.hoisted(() => {
  const cliente = {
    from: vi.fn(() => {
      const query: Record<string, unknown> = {
        select: () => query,
        eq: () => query,
        ilike: () => query,
        limit: async () => ({ data: [{ name: "Flores" }], error: null }),
        maybeSingle: async () => ({ data: null, error: null }),
        upsert: async () => ({ error: null }),
      }
      return query
    }),
  }
  return { cliente }
})
vi.mock("web/lib/supabase/server", () => ({ createServerClient: () => servico.cliente }))

const geocodificador = vi.hoisted(() => ({ geocodificarCep: vi.fn() }))
vi.mock("web/lib/geo/geocodificador", () => geocodificador)

import {
  type AnuncioBruto,
  baseDoAnuncio,
  lerMesDaMudanca,
  mesesDaMudanca,
} from "web/app/api/app/mercado/_comum"
import { lerMudanca } from "web/app/api/app/mercado/_mudanca"
import { PATCH as editar } from "web/app/api/app/mercado/[id]/_editar"
import { GET as detalhe } from "web/app/api/app/mercado/[id]/route"
import { POST as anunciar, GET as listar } from "web/app/api/app/mercado/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const BASE = "http://localhost:3000/api/app/mercado"
const ID = "b5000000-0000-4000-8000-000000000001"
const CIDADE = "00000000-0000-4000-8000-0000000000aa"
const USER = "10000000-0000-4000-8000-000000000010"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}
const context = { params: Promise.resolve({ id: ID }) }

const JANELA = mesesDaMudanca()
const MES = JANELA[3] as string
const MES_PASSADO = (() => {
  const [mes, ano] = (JANELA[0] as string).split("/").map(Number) as [number, number]
  const anterior = mes === 1 ? 12 : mes - 1
  return `${String(anterior).padStart(2, "0")}/${mes === 1 ? ano - 1 : ano}`
})()
const MES_ALEM = (() => {
  const [mes, ano] = (JANELA[24] as string).split("/").map(Number) as [number, number]
  const proximo = mes === 12 ? 1 : mes + 1
  return `${String(proximo).padStart(2, "0")}/${mes === 12 ? ano + 1 : ano}`
})()

const DESAPEGO = {
  chave: ID,
  titulo: "Mudança: geladeira, sofá e mesa",
  bairro: "",
  preco: "450",
  descricao: "Tudo em bom estado, retirada no dia combinado.",
  categoria: "casa_moveis",
  condicao: "used",
  foto: null,
}
const MUDANCA = {
  ...DESAPEGO,
  mesDaMudanca: MES,
  cep: "69000-000",
  localizacaoPublica: "aproximada",
}

type LinhaComEndereco = AnuncioBruto & { address: string | null }
type LinhaLista = Partial<LinhaComEndereco> & { id: string }

function linha(extra: Partial<LinhaComEndereco> = {}): LinhaComEndereco {
  return {
    id: ID,
    kind: "item",
    title: "Mudança: geladeira",
    description: "Geladeira e sofá",
    price_cents: 45000,
    neighborhood: "Flores",
    condition: "used",
    category: "casa_moveis",
    status: "active",
    created_at: "2026-12-01T12:00:00.000Z",
    owner_user_id: "10000000-0000-4000-8000-000000000002",
    address: null,
    localizacao_publica: "aproximada",
    moving_month: MES,
    pickup_note: null,
    available_until: null,
    localities: { city_name: "Manaus" },
    property_details: null,
    listing_photos: [],
    ...extra,
  }
}

type Opcoes = { linhas?: LinhaLista[]; unica?: LinhaComEndereco | null; cepGravado?: string | null }

function cliente(opcoes: Opcoes = {}) {
  const escritas: { tabela: string; valor: Record<string, unknown> }[] = []
  const emCalls: { coluna: string; valores: readonly unknown[] }[] = []
  const eqCalls: { coluna: string; valor: unknown }[] = []
  const from = vi.fn((tabela: string) => {
    let atualizando = false
    const resultado = () => {
      if (tabela === "locality_memberships") {
        return { data: { locality_id: CIDADE, localities: { city_name: "Manaus" } }, error: null }
      }
      if (tabela === "profiles") return { data: { display_name: "Maria" }, error: null }
      if (tabela === "listing_saves") return { data: null, error: null }
      if (tabela === "listings") {
        if (atualizando) return { data: { id: ID }, error: null }
        return { data: opcoes.unica ?? null, error: null }
      }
      return { data: null, error: null }
    }
    const lista = () => ({ data: opcoes.linhas ?? [], error: null })
    const query: Record<string, unknown> = {}
    query["select"] = () => query
    query["update"] = (valor: Record<string, unknown>) => {
      atualizando = true
      escritas.push({ tabela, valor })
      return query
    }
    query["insert"] = (valor: Record<string, unknown>) => {
      atualizando = true
      escritas.push({ tabela, valor })
      return query
    }
    query["in"] = (coluna: string, valores: readonly unknown[]) => {
      emCalls.push({ coluna, valores })
      return query
    }
    query["eq"] = (coluna: string, valor: unknown) => {
      eqCalls.push({ coluna, valor })
      return query
    }
    for (const metodo of ["order", "limit", "lt", "gte", "lte", "ilike", "or", "not"]) {
      query[metodo] = () => query
    }
    query["maybeSingle"] = async () => resultado()
    query["single"] = async () => resultado()
    // biome-ignore lint/suspicious/noThenProperty: builder awaitable do Supabase
    Object.defineProperty(query, "then", {
      value: (resolve: (valor: unknown) => unknown) =>
        Promise.resolve(resolve(tabela === "listings" ? lista() : resultado())),
    })
    return query
  })
  const rpc = vi.fn(async (nome: string) => {
    if (nome === "my_access_level") return { data: 2, error: null }
    if (nome === "read_listing_address") return { data: opcoes.unica?.address ?? null, error: null }
    if (nome === "get_listing_location") {
      const cep = opcoes.cepGravado === undefined ? "69000000" : opcoes.cepGravado
      return {
        data: cep === null ? [] : [{ listing_id: ID, cep, localizacao_publica: "exata" }],
        error: null,
      }
    }
    return { data: ID, error: null }
  })
  const storage = {
    from: () => ({
      remove: vi.fn(),
      createSignedUrls: async (paths: string[]) => ({
        data: paths.map((path) => ({ path, signedUrl: `https://assinada/${path}`, error: null })),
        error: null,
      }),
    }),
  }
  resolver.mockResolvedValue({
    estado: "autenticada",
    usuario: { id: USER, email: "pessoa@example.invalid", appMetadata: {} },
    via: "cookie",
    cliente: { from, rpc, storage },
    cabecalhos: {},
  } as never)
  return { escritas, emCalls, eqCalls, rpc }
}

function post(corpo: unknown) {
  return new NextRequest(BASE, { method: "POST", headers, body: JSON.stringify(corpo) })
}
function patch(corpo: unknown) {
  return new NextRequest(`${BASE}/${ID}`, { method: "PATCH", headers, body: JSON.stringify(corpo) })
}
function get(consulta: string) {
  return new NextRequest(`${BASE}?${consulta}`, { method: "GET", headers })
}
async function json(resposta: Response) {
  return (await resposta.json()) as Record<string, unknown>
}
const gravadoEmListings = (mock: ReturnType<typeof cliente>) =>
  mock.escritas.find((item) => item.tabela === "listings")

beforeEach(() => {
  vi.clearAllMocks()
  geocodificador.geocodificarCep.mockResolvedValue({
    estado: "encontrado",
    coordenada: { latitude: -3.10194, longitude: -60.025, fonte: "brasilapi" },
    endereco: { cidade: "Manaus", bairro: "Flores" },
  })
})

describe("mesesDaMudanca: a janela do mês, sem dia", () => {
  it("vai do mês corrente a 24 meses à frente, todos MM/AAAA", () => {
    expect(JANELA).toHaveLength(25)
    for (const mes of JANELA) expect(mes).toMatch(/^(0[1-9]|1[0-2])\/[0-9]{4}$/)
    expect(new Set(JANELA).size).toBe(25)
  })

  it("usa o fuso de Brasília: 01/01 02:00Z ainda é dezembro", () => {
    expect(mesesDaMudanca(new Date("2027-01-01T02:00:00Z"))[0]).toBe("12/2026")
    expect(mesesDaMudanca(new Date("2027-01-01T04:00:00Z"))[0]).toBe("01/2027")
  })

  it("vira o ano: dezembro seguido de janeiro", () => {
    const meses = mesesDaMudanca(new Date("2026-12-15T12:00:00Z"))
    expect(meses.slice(0, 3)).toEqual(["12/2026", "01/2027", "02/2027"])
    expect(meses[24]).toBe("12/2028")
  })

  it("lerMesDaMudanca só aceita MM/AAAA", () => {
    expect(lerMesDaMudanca("05/2027")).toBe("05/2027")
    for (const ruim of [
      "15/05/2027",
      "2027-05",
      "2027-05-15",
      "13/2027",
      "00/2027",
      "5/2027",
      null,
      undefined,
      "",
    ]) {
      expect(lerMesDaMudanca(ruim)).toBeNull()
    }
  })
})

describe("lerMudanca", () => {
  it("sem mês não é Mudança", () => {
    expect(lerMudanca(DESAPEGO)).toEqual({ tipo: "nenhuma" })
  })

  it.each([
    ["mês passado", MES_PASSADO],
    ["além de 24 meses", MES_ALEM],
    ["com dia", `15/${MES}`],
    ["ISO", "2027-05-15"],
    ["mês 13", "13/2027"],
    ["número", 5],
    ["texto vazio", ""],
  ])("recusa %s", (_nome, mes) => {
    expect(lerMudanca({ ...MUDANCA, mesDaMudanca: mes })).toMatchObject({
      tipo: "invalida",
      campo: "mesDaMudanca",
    })
  })

  it("recusa a Mudança sem CEP, com escolha desconhecida e a exata sem endereço", () => {
    expect(lerMudanca({ ...MUDANCA, cep: "" })).toMatchObject({ tipo: "invalida", campo: "cep" })
    expect(lerMudanca({ ...MUDANCA, localizacaoPublica: "publica" })).toMatchObject({
      tipo: "invalida",
      campo: "localizacaoPublica",
    })
    expect(lerMudanca({ ...MUDANCA, localizacaoPublica: "exata" })).toMatchObject({
      tipo: "invalida",
      campo: "endereco",
    })
    expect(
      lerMudanca({ ...MUDANCA, localizacaoPublica: "exata", endereco: "x".repeat(201) }),
    ).toMatchObject({ tipo: "invalida", campo: "endereco" })
  })

  it("sem escolha, o padrão é a aproximada (nunca a exata)", () => {
    expect(lerMudanca({ ...MUDANCA, localizacaoPublica: undefined })).toMatchObject({
      tipo: "mudanca",
      escolha: "aproximada",
      endereco: null,
    })
  })

  it("na aproximada descarta o endereço escrito", () => {
    expect(lerMudanca({ ...MUDANCA, endereco: "Rua A, 100" })).toMatchObject({
      tipo: "mudanca",
      escolha: "aproximada",
      endereco: null,
    })
  })

  it("na exata normaliza o endereço", () => {
    expect(
      lerMudanca({ ...MUDANCA, localizacaoPublica: "exata", endereco: "  Rua A,   100 " }),
    ).toMatchObject({ tipo: "mudanca", escolha: "exata", endereco: "Rua A, 100" })
  })
})

describe("POST de desapego de Mudança", () => {
  it("aproximada: grava o mês e nenhum endereço, mesmo que a pessoa o escreva", async () => {
    const mock = cliente()
    const resposta = await anunciar(post({ ...MUDANCA, endereco: "Rua A, 100" }))

    expect(resposta.status).toBe(201)
    const escrita = gravadoEmListings(mock)
    expect(escrita?.valor).toMatchObject({
      moving_month: MES,
      localizacao_publica: "aproximada",
      address: null,
      cep: "69000000",
    })
    expect(JSON.stringify(escrita?.valor)).not.toContain("Rua A")
    // a coordenada guardada é a aproximada, nunca a do CEP
    expect(escrita?.valor["latitude"]).not.toBe(-3.10194)
  })

  it("exata: grava o endereço escrito e a coordenada do CEP", async () => {
    const mock = cliente()
    const resposta = await anunciar(
      post({ ...MUDANCA, localizacaoPublica: "exata", endereco: "Rua A, 100" }),
    )

    expect(resposta.status).toBe(201)
    expect(gravadoEmListings(mock)?.valor).toMatchObject({
      moving_month: MES,
      localizacao_publica: "exata",
      address: "Rua A, 100",
      latitude: -3.10194,
    })
  })

  it("exata sem coordenada vira aproximada e o endereço escrito não é guardado", async () => {
    geocodificador.geocodificarCep.mockResolvedValue({
      estado: "sem-coordenada",
      endereco: { cidade: "Manaus", bairro: null },
    })
    const mock = cliente()
    const resposta = await anunciar(
      post({ ...MUDANCA, localizacaoPublica: "exata", endereco: "Rua A, 100" }),
    )

    expect(resposta.status).toBe(201)
    expect(gravadoEmListings(mock)?.valor).toMatchObject({
      localizacao_publica: "aproximada",
      address: null,
    })
  })

  it.each([
    ["mês passado", { mesDaMudanca: MES_PASSADO }, "mesDaMudanca"],
    ["além da janela", { mesDaMudanca: MES_ALEM }, "mesDaMudanca"],
    ["mês com dia", { mesDaMudanca: `15/${MES}` }, "mesDaMudanca"],
    ["sem CEP", { cep: "" }, "cep"],
    ["escolha desconhecida", { localizacaoPublica: "publica" }, "localizacaoPublica"],
    ["exata sem endereço", { localizacaoPublica: "exata" }, "endereco"],
  ])("400 antes de gravar: %s", async (_nome, mudanca, campo) => {
    const mock = cliente()
    const resposta = await anunciar(post({ ...MUDANCA, ...mudanca }))

    expect(resposta.status).toBe(400)
    expect(await json(resposta)).toMatchObject({ erro: "dados-invalidos", campo })
    expect(mock.escritas).toHaveLength(0)
    expect(geocodificador.geocodificarCep).not.toHaveBeenCalled()
  })

  it("o corpo não tem campo de dia: um dia extra não é guardado", async () => {
    const mock = cliente()
    const resposta = await anunciar(post({ ...MUDANCA, diaDaMudanca: "15", moving_day: 15 }))

    expect(resposta.status).toBe(201)
    const texto = JSON.stringify(gravadoEmListings(mock)?.valor)
    expect(texto).not.toContain("diaDaMudanca")
    expect(texto).not.toContain("moving_day")
  })

  it("desapego comum não grava mês nem endereço", async () => {
    const mock = cliente()
    const resposta = await anunciar(post({ ...DESAPEGO, cep: "69000-000", endereco: "Rua A, 100" }))

    expect(resposta.status).toBe(201)
    const valor = gravadoEmListings(mock)?.valor ?? {}
    expect(valor["moving_month"]).toBeUndefined()
    expect(valor["address"]).toBeUndefined()
    expect(valor["localizacao_publica"]).toBe("aproximada")
  })
})

describe("PATCH de desapego de Mudança", () => {
  const EDICAO = {
    titulo: "Mudança: geladeira",
    bairro: "Flores",
    preco: "450",
    descricao: "Geladeira e sofá em bom estado.",
    categoria: "casa_moveis",
    condicao: "used",
  }
  const MEU = linha({ owner_user_id: USER, localizacao_publica: "exata", address: "Rua A, 100" })

  it("trocar para aproximada apaga o endereço gravado", async () => {
    const mock = cliente({
      unica: { ...MEU, locality_id: CIDADE } as never,
    })
    const resposta = await editar(
      patch({ ...EDICAO, localizacaoPublica: "aproximada", cep: "69000-000" }),
      context,
    )

    expect(resposta.status).toBe(200)
    expect(mock.escritas[0]?.valor).toMatchObject({
      address: null,
      localizacao_publica: "aproximada",
    })
    expect(mock.escritas[0]?.valor["moving_month"]).toBeUndefined()
  })

  it("exata sem endereço (nem gravado) é 400", async () => {
    const mock = cliente({
      unica: { ...MEU, address: null, locality_id: CIDADE } as never,
    })
    const resposta = await editar(patch({ ...EDICAO, localizacaoPublica: "exata" }), context)

    expect(resposta.status).toBe(400)
    expect(await json(resposta)).toMatchObject({ campo: "endereco" })
    expect(mock.escritas).toHaveLength(0)
  })

  it("sem CEP gravado nem no corpo é 400 (a Mudança sempre tem origem)", async () => {
    const mock = cliente({
      unica: { ...MEU, locality_id: CIDADE } as never,
      cepGravado: null,
    })
    const resposta = await editar(patch({ ...EDICAO, localizacaoPublica: "aproximada" }), context)

    expect(resposta.status).toBe(400)
    expect(await json(resposta)).toMatchObject({ campo: "cep" })
    expect(mock.escritas).toHaveLength(0)
  })
})

describe("GET da coleção Mudança", () => {
  it("colecao=mudanca filtra pela janela inteira de meses", async () => {
    const mock = cliente({ linhas: [linha()] })
    const resposta = await listar(get("tipo=item&colecao=mudanca"))

    expect(resposta.status).toBe(200)
    expect(mock.emCalls).toContainEqual({ coluna: "moving_month", valores: [...JANELA] })
  })

  it("com mes, restringe àquele mês", async () => {
    const mock = cliente({ linhas: [linha()] })
    const resposta = await listar(get(`tipo=item&colecao=mudanca&mes=${encodeURIComponent(MES)}`))

    expect(resposta.status).toBe(200)
    expect(mock.emCalls).toContainEqual({ coluna: "moving_month", valores: [MES] })
  })

  it("mês válido fora da janela volta vazio, nunca erro nem lista geral", async () => {
    const mock = cliente({ linhas: [linha()] })
    const resposta = await listar(
      get(`tipo=item&colecao=mudanca&mes=${encodeURIComponent(MES_PASSADO)}`),
    )

    expect(resposta.status).toBe(200)
    expect(mock.emCalls).toContainEqual({ coluna: "moving_month", valores: [] })
  })

  it.each([
    ["mes sem a coleção", "tipo=item&mes=05%2F2027"],
    ["coleção desconhecida", "tipo=item&colecao=outra"],
    ["coleção em imóvel", "tipo=property&colecao=mudanca"],
    ["mês com dia", "tipo=item&colecao=mudanca&mes=15%2F05%2F2027"],
    ["mês ISO", "tipo=item&colecao=mudanca&mes=2027-05-15"],
    ["mês 13", "tipo=item&colecao=mudanca&mes=13%2F2027"],
  ])("400: %s", async (_nome, consulta) => {
    cliente()
    const resposta = await listar(get(consulta))

    expect(resposta.status).toBe(400)
  })

  it("sem a coleção, a lista não filtra por mês", async () => {
    const mock = cliente({ linhas: [linha()] })
    await listar(get("tipo=item"))

    expect(mock.emCalls.find((item) => item.coluna === "moving_month")).toBeUndefined()
  })

  it("devolve o mês MM/AAAA e nenhum dia nem endereço no JSON", async () => {
    cliente({ linhas: [linha({ address: "Rua A, 100" })] })
    const resposta = await listar(get("tipo=item&colecao=mudanca"))
    const corpo = await json(resposta)
    const anuncios = corpo["anuncios"] as Record<string, unknown>[]

    expect(anuncios[0]?.["mesDaMudanca"]).toBe(MES)
    const texto = JSON.stringify(corpo)
    expect(texto).not.toMatch(/\d{2}\/\d{2}\/\d{4}/)
    expect(texto).not.toMatch(/\d{4}-\d{2}-\d{2}.*moving/)
    expect(texto).not.toContain("moving_month")
  })

  it("mês corrompido no banco sai como null, não como texto livre", () => {
    expect(baseDoAnuncio(linha({ moving_month: "15/05/2027" })).mesDaMudanca).toBeNull()
    expect(baseDoAnuncio(linha({ moving_month: null })).mesDaMudanca).toBeNull()
  })
})

describe("GET do detalhe: o endereço segue a escolha", () => {
  it("aproximada não vaza o número, mesmo com o texto na linha", async () => {
    cliente({ unica: linha({ localizacao_publica: "aproximada", address: "Rua A, 100" }) })
    const resposta = await detalhe(
      new NextRequest(`${BASE}/${ID}`, { method: "GET", headers }),
      context,
    )

    expect(resposta.status).toBe(200)
    const corpo = await json(resposta)
    const anuncio = corpo["anuncio"] as Record<string, unknown>
    expect(anuncio["endereco"]).toBeNull()
    expect(anuncio["mesDaMudanca"]).toBe(MES)
    expect(JSON.stringify(corpo)).not.toContain("Rua A")
  })

  it("exata mostra o endereço escolhido", async () => {
    cliente({ unica: linha({ localizacao_publica: "exata", address: "Rua A, 100" }) })
    const resposta = await detalhe(
      new NextRequest(`${BASE}/${ID}`, { method: "GET", headers }),
      context,
    )

    const anuncio = (await json(resposta))["anuncio"] as Record<string, unknown>
    expect(anuncio["endereco"]).toBe("Rua A, 100")
  })
})
