import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { GET } from "web/app/api/app/inicio/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

/**
 * V1-002 — lentes e chegada no `/api/app/inicio`.
 *
 * O cliente simulado aplica os `eq` de verdade sobre linhas de fixture: o que a
 * rota devolve é o que a consulta acharia, não o que a rota diz ter pedido. Assim
 * o vazamento de outra cidade, ou de bairro vindo do pedido, aparece no corpo.
 */

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const url = "http://localhost:3000/api/app/inicio"
const SESSAO = "pessoa"
const CIDADE = "cidade-atual"

type Linha = Record<string, unknown>

const ANUNCIOS: Linha[] = [
  {
    id: "a-centro",
    title: "Berço",
    kind: "item",
    price_cents: 1,
    neighborhood: "Centro",
    locality_id: CIDADE,
    status: "active",
  },
  {
    id: "a-flores",
    title: "Sofá",
    kind: "item",
    price_cents: 2,
    neighborhood: "Flores",
    locality_id: CIDADE,
    status: "active",
  },
  // Outra cidade com o mesmo nome de bairro: nunca pode aparecer na lente Bairro.
  {
    id: "a-outra",
    title: "Mesa",
    kind: "item",
    price_cents: 3,
    neighborhood: "Centro",
    locality_id: "cidade-outra",
    status: "active",
  },
]

type Fixture = {
  bairro: string | null
  chegada: Linha | null
}

function cliente(fixture: Fixture) {
  const chamadas: Array<[string, string, unknown]> = []
  const consultas: string[] = []
  const rpcs: Array<[string, Record<string, unknown>]> = []

  const from = (tabela: string) => {
    consultas.push(tabela)
    const filtros: Array<(linha: Linha) => boolean> = []
    let intervalo: [number, number] | null = null
    const base: Linha[] =
      tabela === "listings"
        ? ANUNCIOS
        : tabela === "member_entry_moments"
          ? fixture.chegada === null
            ? []
            : [fixture.chegada]
          : tabela === "locality_memberships"
            ? [
                {
                  user_id: SESSAO,
                  locality_id: CIDADE,
                  localities: { city_name: "Porto Velho" },
                  kind: "current",
                },
              ]
            : []
    const resultado = (): Linha[] => {
      const filtradas = base.filter((linha) => filtros.every((filtro) => filtro(linha)))
      return intervalo === null ? filtradas : filtradas.slice(intervalo[0], intervalo[1] + 1)
    }
    const query: Record<string, unknown> = {}
    for (const metodo of ["select", "order", "limit", "gte", "neq", "in"]) {
      query[metodo] = () => query
    }
    query["eq"] = (coluna: string, valor: unknown) => {
      chamadas.push([tabela, coluna, valor])
      filtros.push((linha) => linha[coluna] === valor)
      return query
    }
    query["range"] = (inicio: number, fim: number) => {
      intervalo = [inicio, fim]
      return query
    }
    query["maybeSingle"] = async () => ({ data: resultado()[0] ?? null, error: null })
    // biome-ignore lint/suspicious/noThenProperty: reproduz o builder do PostgREST
    Object.defineProperty(query, "then", {
      value: (resolve: (valor: unknown) => void) =>
        Promise.resolve(resolve({ data: resultado(), error: null })),
    })
    return query
  }

  const rpc = (nome: string, args: Record<string, unknown>) => {
    rpcs.push([nome, args])
    if (nome === "get_profile_neighborhood") {
      // Como a função do banco: o dono vê o próprio bairro; o id vem da sessão.
      const dono = args["p_user_id"] === SESSAO
      return Promise.resolve({ data: dono ? fixture.bairro : null, error: null })
    }
    return Promise.resolve({ data: [], error: null })
  }

  return { client: { from, rpc }, chamadas, consultas, rpcs }
}

function autenticar(mock: ReturnType<typeof cliente>) {
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: SESSAO },
    cliente: mock.client,
    cabecalhos: {},
  } as never)
}

function diaRelativo(dias: number): string {
  const data = new Date()
  data.setUTCDate(data.getUTCDate() + dias)
  return data.toISOString().slice(0, 10)
}

function chegando(dias: number): Linha {
  return { user_id: SESSAO, moment: "arriving", arrival_date: diaRelativo(dias) }
}

async function ler(caminho = "") {
  const resposta = await GET(new NextRequest(`${url}${caminho}`))
  return { status: resposta.status, corpo: await resposta.json() }
}

const idsDosAnuncios = (corpo: { anuncios: Array<{ id: string }> }) =>
  corpo.anuncios.map((anuncio) => anuncio.id)

describe("lente do início (V1-002)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
  })

  it("sem lente pedida, a lente é a cidade; o bairro do perfil só diz se a opção existe", async () => {
    const mock = cliente({ bairro: "Centro", chegada: null })
    autenticar(mock)
    const { status, corpo } = await ler()
    expect(status).toBe(200)
    expect(corpo).toMatchObject({ cidade: "Porto Velho", lente: "cidade", bairro: "Centro" })
    expect(idsDosAnuncios(corpo)).toEqual(["a-centro", "a-flores"])
  })

  it("lente Bairro filtra os anúncios pelo bairro do próprio membro, dentro da cidade", async () => {
    const mock = cliente({ bairro: "Centro", chegada: null })
    autenticar(mock)
    const { status, corpo } = await ler("?lente=bairro")
    expect(status).toBe(200)
    expect(corpo.lente).toBe("bairro")
    // a-outra tem o mesmo bairro, mas é de outra cidade: fica fora (teste negativo de cidade).
    expect(idsDosAnuncios(corpo)).toEqual(["a-centro"])
    expect(mock.chamadas).toContainEqual(["listings", "neighborhood", "Centro"])
    expect(mock.chamadas).toContainEqual(["listings", "locality_id", CIDADE])
  })

  it("sem bairro no perfil, Bairro vira cidade inteira e a opção não existe (bairro null)", async () => {
    const mock = cliente({ bairro: null, chegada: null })
    autenticar(mock)
    const { corpo } = await ler("?lente=bairro")
    expect(corpo).toMatchObject({ lente: "cidade", bairro: null })
    expect(idsDosAnuncios(corpo)).toEqual(["a-centro", "a-flores"])
    expect(mock.chamadas.some(([, coluna]) => coluna === "neighborhood")).toBe(false)
  })

  it("lente fora do contrato é recusada com 400 e não consulta anúncio algum", async () => {
    const mock = cliente({ bairro: "Centro", chegada: null })
    autenticar(mock)
    for (const caminho of ["?lente=vila", "?lente=BAIRRO", "?lente=", "?lente=bairro%20"]) {
      const { status, corpo } = await ler(caminho)
      expect(status).toBe(400)
      expect(corpo).toEqual({ erro: "parametro-invalido" })
    }
    expect(mock.consultas).not.toContain("listings")
  })

  it("o bairro vem da sessão: ?bairro= e ?cidade= no pedido não mudam o recorte", async () => {
    const mock = cliente({ bairro: "Centro", chegada: null })
    autenticar(mock)
    const { corpo } = await ler(
      "?lente=bairro&bairro=Flores&cidade=cidade-outra&locality_id=cidade-outra",
    )
    expect(idsDosAnuncios(corpo)).toEqual(["a-centro"])
    expect(mock.rpcs).toContainEqual(["get_profile_neighborhood", { p_user_id: SESSAO }])
  })

  it("a chegada aparece só para chegada declarada recente (até 120 dias atrás ou 90 à frente)", async () => {
    const casos: Array<[Linha | null, boolean]> = [
      [chegando(-10), true],
      [chegando(30), true],
      [chegando(-400), false],
      [chegando(200), false],
      [{ user_id: SESSAO, moment: "resident", arrival_date: null }, false],
      [null, false],
    ]
    for (const [chegada, esperado] of casos) {
      const mock = cliente({ bairro: null, chegada })
      autenticar(mock)
      const { corpo } = await ler()
      expect(corpo.chegada !== null).toBe(esperado)
      if (esperado) expect(corpo.chegada).toEqual({ data: chegada?.["arrival_date"] })
    }
  })

  it("a leitura da chegada usa a sessão, nunca um id vindo do pedido", async () => {
    const mock = cliente({ bairro: null, chegada: chegando(-5) })
    autenticar(mock)
    await ler("?user_id=outra-pessoa")
    expect(mock.chamadas).toContainEqual(["member_entry_moments", "user_id", SESSAO])
    expect(mock.chamadas.some(([, , valor]) => valor === "outra-pessoa")).toBe(false)
  })
})
