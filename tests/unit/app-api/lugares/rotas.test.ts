import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { GET as abrir } from "web/app/api/app/lugares/[id]/route"
import { GET as listar } from "web/app/api/app/lugares/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { palavrasDoTermo } from "web/lib/search/locais"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const BASE = "http://localhost:3000/api/app/lugares"
const ID = "a0000000-0000-4000-8000-000000000001"

function autenticar(opcoes: { semCidade?: boolean; falha?: string; lugar?: unknown } = {}) {
  const rpc: Array<[string, Record<string, unknown>]> = []
  const filtros: Array<[string, string, unknown]> = []
  const erro = (nome: string) => (opcoes.falha === nome ? { message: "segredo postgres" } : null)
  const client = {
    rpc: async (nome: string, args: Record<string, unknown>) => {
      rpc.push([nome, args])
      if (nome === "get_profile_neighborhood") return { data: "Flores", error: erro(nome) }
      return {
        data: {
          total: 31,
          by_offer: true,
          only_schools: false,
          items: [{ id: ID }],
          specialties: [["Pediatra", 31]],
          neighborhoods: [["Centro", 4]],
        },
        error: erro(nome),
      }
    },
    from: (tabela: string) => {
      const query = {
        select: () => query,
        order: () => query,
        limit: () => query,
        eq: (coluna: string, valor: unknown) => {
          filtros.push([tabela, coluna, valor])
          return query
        },
        maybeSingle: async () =>
          tabela === "locality_memberships"
            ? {
                data: opcoes.semCidade
                  ? null
                  : { locality_id: "cidade-atual", localities: { city_name: "Manaus" } },
                error: null,
              }
            : { data: opcoes.lugar ?? null, error: erro(tabela) },
      }
      return query
    },
  }
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: "pessoa" },
    cliente: client,
    cabecalhos: {},
  } as never)
  return { rpc, filtros }
}

const lista = (busca = "") => listar(new NextRequest(`${BASE}${busca}`))
const ficha = (id = ID) =>
  abrir(new NextRequest(`${BASE}/${id}`), { params: Promise.resolve({ id }) })

beforeEach(() =>
  resolver.mockResolvedValue({
    estado: "recusada",
    sessao: { estado: "recusada", motivo: "sem-credencial" },
  } as never),
)

describe("lista de saúde e escolas", () => {
  it("sem conta não lista nem abre", async () => {
    expect((await lista("?area=saude")).status).toBe(401)
    expect((await ficha()).status).toBe(401)
  })
  it("leva os filtros ao banco, na cidade da sessão", async () => {
    const { rpc } = autenticar()
    const resposta = await lista("?area=saude&faz=Pediatra&bairro=Centro&publica=1&pagina=2")
    expect(resposta.status).toBe(200)
    expect(rpc.find(([nome]) => nome === "search_local_services")?.[1]).toEqual({
      p_locality_id: "cidade-atual",
      p_terms: [],
      p_kind: "health",
      p_specialty: "Pediatra",
      p_neighborhood: "Centro",
      p_public_only: true,
      p_near: "Flores",
      p_limit: 30,
      p_offset: 30,
    })
    expect(await resposta.json()).toMatchObject({ cidade: "Manaus", total: 31, proximo: null })
  })
  it("a primeira página diz qual é a próxima", async () => {
    autenticar()
    expect((await (await lista("?area=escolas")).json()).proximo).toBe(2)
  })
  it("recusa parâmetro fora do combinado antes do banco", async () => {
    const { rpc } = autenticar()
    for (const busca of ["?area=outra", "?area=toString", "?pagina=0", "?pagina=x", "?pagina=201"])
      expect((await lista(busca)).status).toBe(400)
    expect((await lista(`?q=${"a".repeat(101)}`)).status).toBe(400)
    expect(rpc).toHaveLength(0)
  })
  it("o bairro do perfil que falha não derruba a lista", async () => {
    autenticar({ falha: "get_profile_neighborhood" })
    expect((await lista("?area=saude")).status).toBe(200)
  })
  it("sem cidade é 403; falha do banco é 503 sem eco", async () => {
    autenticar({ semCidade: true })
    expect((await lista("?area=saude")).status).toBe(403)
    autenticar({ falha: "search_local_services" })
    const resposta = await lista("?area=saude")
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo")
  })
})

describe("página do lugar", () => {
  it("abre o lugar da cidade da sessão", async () => {
    const { filtros } = autenticar({ lugar: { id: ID, name: "Posto Fictício" } })
    const resposta = await ficha()
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).lugar.name).toBe("Posto Fictício")
    expect(filtros).toContainEqual(["local_services", "locality_id", "cidade-atual"])
  })
  it("id torto, lugar de outra cidade e falha não revelam nada", async () => {
    autenticar()
    expect((await ficha("1")).status).toBe(404)
    expect((await ficha()).status).toBe(404)
    autenticar({ falha: "local_services" })
    const resposta = await ficha()
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo")
  })
})

describe("palavras da busca de lugares", () => {
  it("tira palavra solta, acento e caractere de padrão", () => {
    expect(palavrasDoTermo("Preciso de um pediatra perto")).toEqual(["pediat"])
    expect(palavrasDoTermo("hospitais %_ creches")).toEqual(["hospita", "creche"])
    expect(palavrasDoTermo("de para com")).toEqual([])
  })
})
