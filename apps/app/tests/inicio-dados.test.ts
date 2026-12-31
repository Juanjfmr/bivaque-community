import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { buscarNaCidade, lerInicio } from "@/lib/dados/inicio"
import { EXPLORAR, negocioDoGrupo, rotuloDaCategoria } from "@/src/inicio/categorias"

afterEach(() => vi.unstubAllGlobals())

const corpoDoInicio = {
  cidade: "Manaus",
  perguntas: [{ id: "p", title: "Escola", reply_count: 2, is_resolved: false, group_name: "Mães" }],
  eventos: [{ id: "e", title: "Piquenique", venue: "Parque", starts_at: "2026-11-08T14:00:00Z" }],
  anuncios: [
    { id: "a", title: "Berço", kind: "item", price_cents: 25000, neighborhood: "Centro" },
    { id: "b", title: "Casa", kind: "property", price_cents: null, neighborhood: null },
  ],
  negocios: [{ id: "n", display_name: "Eletricista", category: "casa_e_reformas" }],
  grupos: [{ id: "g", name: "Vizinhos", members: 3 }],
  proximo: null,
}

describe("dados do início e busca", () => {
  it("lê as seções da cidade com preço, contagens e transmite o cancelamento", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(corpoDoInicio)))
    vi.stubGlobal("fetch", fetch)
    const controle = new AbortController()
    const dados = await lerInicio({ signal: controle.signal })
    expect(dados.perguntas[0]).toMatchObject({ title: "Escola", respostas: 2, grupo: "Mães" })
    expect(dados.anuncios.map((a) => a.precoCentavos)).toEqual([25000, null])
    expect(dados.negocios[0]).toEqual({
      id: "n",
      nome: "Eletricista",
      categoria: "casa_e_reformas",
    })
    expect(dados.grupos[0]).toEqual({ id: "g", nome: "Vizinhos", membros: 3 })
    expect(dados.eventos[0]?.local).toBe("Parque")
    expect(fetch).toHaveBeenCalledWith(
      "/api/app/inicio",
      expect.objectContaining({ signal: controle.signal }),
    )
  })
  it("lê o total e os negócios do bairro; servidor antigo fica sem os dois", async () => {
    const responder = (extra: object) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(JSON.stringify({ ...corpoDoInicio, ...extra }))),
      )
    responder({
      negocios_total: 7,
      negocios_bairro: { total: 1, itens: corpoDoInicio.negocios },
    })
    const dados = await lerInicio()
    expect(dados.totalDeNegocios).toBe(7)
    expect(dados.negociosDoBairro).toMatchObject({ total: 1, itens: [{ id: "n" }] })

    expect(dados.negociosDoBairro).not.toHaveProperty("moradores")

    const daVila = { ...corpoDoInicio.negocios[0], vila: "mora" }
    responder({ negocios_bairro: { total: 1, itens: [daVila], moradores: 1 } })
    expect((await lerInicio()).negociosDoBairro).toMatchObject({
      moradores: 1,
      itens: [{ id: "n", vila: "mora" }],
    })

    responder({})
    const antigo = await lerInicio()
    expect(antigo.totalDeNegocios).toBeNull()
    expect(antigo.negociosDoBairro).toBeNull()

    responder({ negocios_bairro: { total: 1 } })
    await expect(lerInicio()).rejects.toBeInstanceOf(FalhaDaApi)
  })
  it("codifica a consulta e mantém os cinco tipos", async () => {
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            cidade: "Manaus",
            perguntas: [],
            anuncios: [],
            grupos: [{ id: "g", name: "Vizinhos", members: 1 }],
            negocios: [],
            guia: [{ id: "x", name: "Mercado", description: "Perto" }],
          }),
        ),
    )
    vi.stubGlobal("fetch", fetch)
    const dados = await buscarNaCidade("escola & casa")
    expect(dados.guia[0]).toEqual({ id: "x", title: "Mercado", detalhe: "Perto" })
    expect(dados.grupos[0]?.membros).toBe(1)
    expect(fetch).toHaveBeenCalledWith("/api/app/busca?q=escola%20%26%20casa", expect.anything())
  })
  it("lê os lugares de saúde e escola, aceita a falta deles e recusa tipo desconhecido", async () => {
    const corpo = {
      cidade: "Manaus",
      perguntas: [],
      anuncios: [],
      grupos: [],
      negocios: [],
      guia: [],
    }
    const local = {
      id: "l",
      kind: "health",
      name: "Clínica Exemplo",
      service_type: "Clínica",
      specialties: ["Pediatra"],
      neighborhood: null,
      phone: null,
      source: "Lista pública de teste",
    }
    const responder = (dados: object) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(JSON.stringify(dados))),
      )
    responder({ ...corpo, locais: [local] })
    expect((await buscarNaCidade("pediatra")).locais).toEqual([
      {
        id: "l",
        area: "health",
        nome: "Clínica Exemplo",
        tipo: "Clínica",
        faz: ["Pediatra"],
        bairro: null,
        sus: false,
        fonte: "Lista pública de teste",
      },
    ])
    expect((await buscarNaCidade("pediatra")).totalDeLocais).toBe(1)
    responder({ ...corpo, locais: [local], locais_total: 41, locais_por_tipo: true })
    expect(await buscarNaCidade("pediatra")).toMatchObject({
      totalDeLocais: 41,
      locaisPorTipo: true,
    })
    responder(corpo)
    expect((await buscarNaCidade("pediatra")).locais).toEqual([])
    responder({ ...corpo, locais: [{ ...local, kind: "quartel" }] })
    await expect(buscarNaCidade("pediatra")).rejects.toBeInstanceOf(FalhaDaApi)
  })
  it("recusa resposta incompleta em vez de inventar vazio", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ cidade: "Manaus" }))),
    )
    await expect(lerInicio()).rejects.toBeInstanceOf(FalhaDaApi)
  })
  it("recusa item sem título", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ ...corpoDoInicio, anuncios: [{ id: "a", kind: "item" }] })),
      ),
    )
    await expect(lerInicio()).rejects.toBeInstanceOf(FalhaDaApi)
  })
  it("lê a foto do anúncio e trata ausente ou nula como null (servidor antigo)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              ...corpoDoInicio,
              anuncios: [
                {
                  id: "a",
                  title: "Berço",
                  kind: "item",
                  price_cents: 25000,
                  neighborhood: "Centro",
                  foto: "https://midia.example.invalid/a.jpg",
                },
                { id: "b", title: "Casa", kind: "property", price_cents: null, neighborhood: null },
                {
                  id: "c",
                  title: "Mesa",
                  kind: "item",
                  price_cents: 0,
                  neighborhood: null,
                  foto: null,
                },
              ],
            }),
          ),
      ),
    )
    const dados = await lerInicio()
    expect(dados.anuncios.map((anuncio) => anuncio.foto)).toEqual([
      "https://midia.example.invalid/a.jpg",
      null,
      null,
    ])
  })
})

describe("categorias de negócio", () => {
  it("dá rótulo ao código e mantém o desconhecido como veio", () => {
    expect(rotuloDaCategoria("saude_e_bem_estar")).toBe("Saúde e bem-estar")
    expect(rotuloDaCategoria("outra")).toBe("outra")
  })
  it("agrupa os códigos da grade Explorar", () => {
    expect(EXPLORAR.map((g) => g.id)).toContain("reparos")
    expect(negocioDoGrupo("reparos", "assistencia_tecnica")).toBe(true)
    expect(negocioDoGrupo("reparos", "pets")).toBe(false)
    expect(negocioDoGrupo(null, "pets")).toBe(false)
  })
})
