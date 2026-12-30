import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { GET } from "web/app/api/app/inicio/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const url = "http://localhost:3000/api/app/inicio"
const SESSAO = "pessoa"
const CIDADE = "cidade-atual"

type Linha = Record<string, unknown>
type Foto = { path: string; position: number }

const ANUNCIOS: Linha[] = [
  {
    id: "com-foto",
    title: "Sofá",
    kind: "item",
    price_cents: 100,
    neighborhood: "Centro",
    locality_id: CIDADE,
    status: "active",
    listing_photos: [
      { path: "fotos/capa-antiga.jpg", position: 1 },
      { path: "fotos/capa.jpg", position: 0 },
    ],
  },
  {
    id: "sem-foto",
    title: "Mesa",
    kind: "item",
    price_cents: 200,
    neighborhood: "Centro",
    locality_id: CIDADE,
    status: "active",
    listing_photos: [],
  },
]

function cliente(opcoes: { assinar?: (path: string) => Promise<unknown> } = {}) {
  const from = (tabela: string) => {
    const filtros: Array<(linha: Linha) => boolean> = []
    const base: Linha[] =
      tabela === "listings"
        ? ANUNCIOS
        : tabela === "locality_memberships"
          ? [
              {
                user_id: SESSAO,
                locality_id: CIDADE,
                localities: { city_name: "Manaus" },
                kind: "current",
              },
            ]
          : []
    const resultado = () => base.filter((linha) => filtros.every((filtro) => filtro(linha)))
    const query: Record<string, unknown> = {}
    for (const metodo of ["select", "order", "limit", "gte", "neq", "in", "or"]) {
      query[metodo] = () => query
    }
    query["eq"] = (coluna: string, valor: unknown) => {
      filtros.push((linha) => linha[coluna] === valor)
      return query
    }
    query["range"] = () => query
    query["maybeSingle"] = async () => ({ data: resultado()[0] ?? null, error: null })
    // biome-ignore lint/suspicious/noThenProperty: reproduz o builder do PostgREST
    Object.defineProperty(query, "then", {
      value: (resolve: (valor: unknown) => void) =>
        Promise.resolve(resolve({ data: resultado(), error: null })),
    })
    return query
  }

  const rpc = (nome: string) => {
    if (nome === "get_profile_neighborhood") return Promise.resolve({ data: null, error: null })
    return Promise.resolve({ data: [], error: null })
  }

  const storage = {
    from: () => ({
      createSignedUrls: async ([path]: string[]) => {
        if (opcoes.assinar) return await opcoes.assinar(path ?? "")
        const foto = ANUNCIOS.flatMap((linha) => (linha["listing_photos"] as Foto[]) ?? []).find(
          (item) => item.path === path,
        )
        const posicao = foto?.position === 0 ? "capa" : "antiga"
        return {
          data: [{ path, signedUrl: `https://midia.example.invalid/${posicao}`, error: null }],
          error: null,
        }
      },
    }),
  }

  return { client: { from, rpc, storage } }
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

async function ler() {
  return await GET(new NextRequest(url))
}

describe("foto dos desapegos no Início", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("devolve a URL assinada da primeira foto por posição no anúncio com foto", async () => {
    autenticar(cliente())
    const resposta = await ler()
    expect(resposta.status).toBe(200)
    const corpo = (await resposta.json()) as {
      anuncios: Record<string, unknown>[]
    }
    expect(corpo.anuncios[0]).toEqual({
      id: "com-foto",
      title: "Sofá",
      kind: "item",
      price_cents: 100,
      neighborhood: "Centro",
      foto: "https://midia.example.invalid/capa",
    })
    expect(JSON.stringify(corpo)).not.toContain("listing_photos")
    expect(JSON.stringify(corpo)).not.toContain("fotos/capa")
  })

  it("anúncio sem foto fica com foto null", async () => {
    autenticar(cliente())
    const corpo = (await (await ler()).json()) as { anuncios: Record<string, unknown>[] }
    expect(corpo.anuncios[1]).toMatchObject({ id: "sem-foto", foto: null })
  })

  it("falha ao ler a foto vira null e não derruba o Início", async () => {
    autenticar(
      cliente({
        assinar: async () => {
          throw new Error("segredo storage")
        },
      }),
    )
    const resposta = await ler()
    expect(resposta.status).toBe(200)
    const texto = await resposta.text()
    expect(texto).not.toContain("segredo storage")
    const corpo = JSON.parse(texto) as { anuncios: Record<string, unknown>[] }
    expect(corpo.anuncios.map((anuncio) => anuncio["foto"])).toEqual([null, null])
  })
})
