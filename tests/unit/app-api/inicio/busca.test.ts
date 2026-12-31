import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { GET } from "web/app/api/app/busca/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { padraoDoTermo, termoBuscavel } from "web/lib/search/params"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const url = "http://localhost:3000/api/app/busca"

const achado = (id: string) => ({ id, display_name: id, category: "beleza" })

function autenticar(
  falha = "",
  semCidade = false,
  bairros = ["Centro"],
  { marcas = [], negocios }: { marcas?: string[]; negocios?: string[] } = {},
) {
  const filtros: Array<[string, string, unknown]> = []
  const padroes: Array<[string, string, string]> = []
  const selects: Array<[string, string]> = []
  const rpcArgs: Array<[string, Record<string, unknown>]> = []
  function resposta(tabela: string) {
    if (tabela === "provider_village_marks")
      return tabela === falha
        ? { data: null, error: { message: "segredo postgres" } }
        : { data: marcas.map((id) => ({ provider_id: id, relation: "lives" })), error: null }
    if (tabela === "search_providers" && negocios !== undefined)
      return { data: negocios.map(achado), error: null }
    if (tabela === "get_profile_neighborhood") return { data: "Centro", error: null }
    if (tabela === "search_local_services")
      return tabela === falha
        ? { data: null, error: { message: "segredo postgres" } }
        : { data: { total: 41, by_offer: true, items: [{ id: tabela }] }, error: null }
    if (tabela === "count_provider_referrals")
      return {
        data: [{ provider_id: "search_providers", total: 3 }],
        error: tabela === falha ? { message: "segredo postgres" } : null,
      }
    if (tabela === "provider_profiles")
      return {
        data: [{ id: "search_providers", neighborhoods_served: bairros }],
        error: null,
      }
    if (tabela === "locality_memberships")
      return {
        data: semCidade
          ? null
          : { locality_id: "cidade-atual", localities: { city_name: "Manaus" } },
        error: null,
      }
    // Vínculos vêm só com group_id (colunas concedidas); dois membros aprovados em "groups".
    if (tabela === "group_memberships")
      return {
        data: [{ group_id: "groups" }, { group_id: "groups" }],
        error: tabela === falha ? { message: "segredo postgres" } : null,
      }
    return {
      data: [
        {
          id: tabela,
          title: "Casa",
          name: "Casa",
          display_name: "Casa",
          category: "casa_e_reformas",
          description: "d",
          kind: "item",
          price_cents: 1000,
          neighborhood: "Centro",
          reply_count: 1,
          is_resolved: false,
          group_name: null,
          matched_reply_body: "texto da resposta",
          reach_source: "paid",
          bio: "segredo da bio",
        },
      ],
      error: tabela === falha ? { message: "segredo postgres" } : null,
    }
  }
  function from(tabela: string) {
    const query: Record<string, unknown> = {}
    for (const metodo of ["order", "limit", "or"]) query[metodo] = () => query
    query["select"] = (colunas: string) => {
      selects.push([tabela, colunas])
      return query
    }
    query["in"] = () => query
    query["ilike"] = (coluna: string, padrao: string) => {
      padroes.push([tabela, coluna, padrao])
      return query
    }
    query["eq"] = (coluna: string, valor: unknown) => {
      filtros.push([tabela, coluna, valor])
      return query
    }
    query["maybeSingle"] = async () => resposta(tabela)
    // biome-ignore lint/suspicious/noThenProperty: reproduz o builder do PostgREST
    Object.defineProperty(query, "then", {
      value: (resolve: (valor: unknown) => void) => Promise.resolve(resolve(resposta(tabela))),
    })
    return query
  }
  const client = {
    from,
    rpc: (nome: string, args?: Record<string, unknown>) => {
      rpcArgs.push([nome, args ?? {}])
      return Promise.resolve(resposta(nome))
    },
  }
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: "pessoa" },
    cliente: client,
    cabecalhos: {},
  } as never)
  return { filtros, padroes, selects, rpcArgs }
}

const buscar = (consulta: string) =>
  GET(new NextRequest(`${url}?q=${encodeURIComponent(consulta)}`))

describe("busca do app", () => {
  beforeEach(() =>
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never),
  )
  it("exige sessão", async () => expect((await buscar("casa")).status).toBe(401))
  it("recusa termo vazio, curto, só de pontuação ou comprido", async () => {
    autenticar()
    expect((await GET(new NextRequest(url))).status).toBe(400)
    for (const termo of ["a", " a ", "!!", "--", "%%", "a".repeat(101)])
      expect((await buscar(termo)).status).toBe(400)
    expect((await buscar("ab")).status).toBe(200)
  })
  it("recusa quem não tem cidade atual", async () => {
    autenticar("", true)
    expect((await buscar("casa")).status).toBe(403)
  })
  it("devolve os seis tipos na cidade da sessão, só com os campos que a tela usa", async () => {
    const { filtros, selects } = autenticar()
    const resposta = await buscar("casa")
    expect(resposta.status).toBe(200)
    const corpo = await resposta.json()
    for (const tipo of ["perguntas", "grupos", "anuncios", "negocios", "guia", "locais"])
      expect(corpo[tipo]).toHaveLength(1)
    expect(corpo.perguntas[0]).toEqual({
      id: "list_indications",
      title: "Casa",
      reply_count: 1,
      is_resolved: false,
      group_name: null,
    })
    expect(corpo.negocios[0]).toEqual({
      id: "search_providers",
      display_name: "Casa",
      category: "casa_e_reformas",
      neighborhood: "Centro",
      referrals: 3,
    })
    expect(corpo.grupos[0]).toEqual({ id: "groups", name: "Casa", members: 2 })
    expect(filtros).toContainEqual(["groups", "locality_id", "cidade-atual"])
    expect(filtros).toContainEqual(["arrival_guide_entries", "status", "approved"])
    // Sem embed `group_memberships(count)`: a contagem vem de linhas por group_id.
    expect(selects).toContainEqual(["groups", "id,name"])
    expect(selects).toContainEqual(["group_memberships", "group_id"])
    expect(selects.some(([, colunas]) => colunas.includes("count"))).toBe(false)
  })
  it("não escolhe bairro quando o negócio atende vários", async () => {
    autenticar("", false, ["Centro", "Flores"])
    const corpo = await (await buscar("casa")).json()
    expect(corpo.negocios[0].neighborhood).toBeNull()
  })
  it("quem mora na vila vê primeiro os da vila, mesmo os que ficariam fora do corte", async () => {
    const negocios = Array.from({ length: 25 }, (_, i) => `n${i}`)
    const ids = async () =>
      ((await (await buscar("casa")).json()).negocios as { id: string }[]).map(({ id }) => id)
    autenticar("", false, [], { negocios, marcas: ["n3", "n24"] })
    const daVila = await ids()
    expect(daVila.slice(0, 4)).toEqual(["n3", "n24", "n0", "n1"])
    expect(daVila).toHaveLength(20)
    // Sem marca legível (quem não mora nela) ou com falha, a ordem é a de sempre.
    autenticar("", false, [], { negocios })
    expect(await ids()).toEqual(negocios.slice(0, 20))
    autenticar("provider_village_marks", false, [], { negocios, marcas: ["n24"] })
    expect(await ids()).toEqual(negocios.slice(0, 20))
  })
  it("não devolve resultado sem a contagem de indicações", async () => {
    autenticar("count_provider_referrals")
    const resposta = await buscar("casa")
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo postgres")
  })
  it("escapa o termo hostil no padrão do ilike", async () => {
    const { padroes } = autenticar()
    const resposta = await buscar(String.raw`a,b)(%*"'_\c`)
    expect(resposta.status).toBe(200)
    const esperado = String.raw`%a,b)(\%"'\_\\c%`
    expect(padroes).toContainEqual(["groups", "name", esperado])
    expect(padroes).toContainEqual(["listings", "title", esperado])
    expect(padroes).toContainEqual(["arrival_guide_entries", "name", esperado])
  })
  it("procura saúde e escolas na cidade da sessão, por palavra, com o total", async () => {
    const { rpcArgs } = autenticar()
    const corpo = await (await buscar("Procuro pediatra em  São José")).json()
    expect(rpcArgs.find(([nome]) => nome === "search_local_services")?.[1]).toEqual({
      p_locality_id: "cidade-atual",
      p_terms: ["pediat", "sao", "jose"],
      p_near: "Centro",
      p_public_only: false,
      p_limit: 20,
      p_offset: 0,
    })
    expect(corpo).toMatchObject({ locais_total: 41, locais_por_tipo: true })
  })
  it("falha só em saúde e escolas não derruba o resto da busca", async () => {
    autenticar("search_local_services")
    const resposta = await buscar("casa")
    expect(resposta.status).toBe(200)
    const corpo = await resposta.json()
    expect(corpo.locais).toEqual([])
    expect(corpo.locais_total).toBe(0)
    expect(corpo.negocios).toHaveLength(1)
  })
  it("não esconde falha de leitura nem expõe o banco", async () => {
    autenticar("groups")
    const resposta = await buscar("casa")
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo postgres")
  })
  it("devolve 503 quando só a contagem de membros falha, sem lista vazia", async () => {
    autenticar("group_memberships")
    const resposta = await buscar("casa")
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo postgres")
  })
  it("o tópico da lista fechada estreita só as perguntas da busca", async () => {
    const { rpcArgs } = autenticar()
    const resposta = await GET(new NextRequest(`${url}?q=casa&topico=moradia`))
    expect(resposta.status).toBe(200)
    expect(rpcArgs).toContainEqual([
      "list_indications",
      expect.objectContaining({ p_category: "moradia" }),
    ])
    expect(rpcArgs).toContainEqual([
      "search_providers",
      expect.not.objectContaining({ p_category: expect.anything() }),
    ])
  })
  it("tópico fora da lista fechada é 400, antes de consultar o banco", async () => {
    const { rpcArgs } = autenticar()
    expect((await GET(new NextRequest(`${url}?q=casa&topico=livre`))).status).toBe(400)
    expect(rpcArgs).toHaveLength(0)
  })
})

describe("termo da busca", () => {
  it("exige 2 caracteres e ao menos uma letra ou número", () => {
    expect(termoBuscavel("ab")).toBe(true)
    expect(termoBuscavel("é!")).toBe(true)
    expect(termoBuscavel("a")).toBe(false)
    expect(termoBuscavel("*%")).toBe(false)
  })
  it("escapa curingas e descarta o asterisco", () => {
    expect(padraoDoTermo(String.raw`50%_off\*`)).toBe(String.raw`%50\%\_off\\%`)
  })
})
