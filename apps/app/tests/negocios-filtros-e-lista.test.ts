import { describe, expect, it } from "vitest"
import type { ListaDeNegocios, ResumoDoNegocio } from "@/lib/dados/negocios"
import { juntarNegocios } from "@/src/negocios/consulta"
import {
  buscaComFiltros,
  categoriaDaConsulta,
  FILTROS_DE_NEGOCIOS_VAZIOS,
  filtrarNegocios,
  lerFiltrosDeNegocios,
  temFiltroAtivo,
  urlComFiltros,
} from "@/src/negocios/filtros"

function resumo(partes: Partial<ResumoDoNegocio> & { id: string; nome: string }): ResumoDoNegocio {
  return {
    categoria: "casa_e_reformas",
    categoriaNome: "Casa e reformas",
    descricao: null,
    reivindicado: false,
    indicacoes: 0,
    ...partes,
  }
}

function pagina(partes: Partial<ListaDeNegocios> = {}): ListaDeNegocios {
  return {
    negocios: [],
    categorias: [
      { id: "casa_e_reformas", nome: "Casa e reformas" },
      { id: "assistencia_tecnica", nome: "Assistência técnica" },
    ],
    cidade: "Cidade Nova",
    proximo: null,
    comFotos: 0,
    ...partes,
  }
}

describe("filtros de Negócios na URL", () => {
  it("sem parâmetro é a lista sem filtro", () => {
    expect(lerFiltrosDeNegocios({})).toEqual(FILTROS_DE_NEGOCIOS_VAZIOS)
    expect(lerFiltrosDeNegocios("")).toEqual(FILTROS_DE_NEGOCIOS_VAZIOS)
  })

  it("lê busca, categoria, grupo do Explorar e salvos", () => {
    expect(
      lerFiltrosDeNegocios({
        q: "  chaveiro ",
        categoria: "casa_e_reformas",
        grupo: "reparos",
        salvo: "1",
      }),
    ).toEqual({
      q: "chaveiro",
      categoria: "casa_e_reformas",
      grupo: "reparos",
      salvo: true,
    })
    expect(lerFiltrosDeNegocios("?q=limpeza&categoria=pets&salvo=1")).toEqual({
      q: "limpeza",
      categoria: "pets",
      grupo: null,
      salvo: true,
    })
  })

  it("categoria desconhecida e valor torto não inventam filtro (negativo)", () => {
    expect(lerFiltrosDeNegocios({ categoria: "banco" }).categoria).toBeNull()
    expect(lerFiltrosDeNegocios({ categoria: "" }).categoria).toBeNull()
    expect(lerFiltrosDeNegocios({ categoria: ["pets", "beleza"] }).categoria).toBeNull()
    expect(lerFiltrosDeNegocios({ grupo: "inexistente" }).grupo).toBeNull()
    expect(lerFiltrosDeNegocios({ grupo: "" }).grupo).toBeNull()
    expect(lerFiltrosDeNegocios({ q: 42 }).q).toBe("")
    expect(lerFiltrosDeNegocios({ salvo: "0" }).salvo).toBe(false)
    expect(lerFiltrosDeNegocios({ salvo: "sim" }).salvo).toBe(false)
    expect(lerFiltrosDeNegocios("?grupo=42").grupo).toBeNull()
  })

  it("filtro no padrão some do endereço; filtro ativo volta e é lido de novo", () => {
    expect(urlComFiltros("/negocios", FILTROS_DE_NEGOCIOS_VAZIOS)).toBe("/negocios")
    const url = urlComFiltros("/negocios", {
      q: "chaveiro",
      categoria: "casa_e_reformas",
      grupo: null,
      salvo: true,
    })
    expect(url).toBe("/negocios?q=chaveiro&categoria=casa_e_reformas&salvo=1")
    const busca = url.slice("/negocios".length)
    expect(lerFiltrosDeNegocios(busca)).toEqual({
      q: "chaveiro",
      categoria: "casa_e_reformas",
      grupo: null,
      salvo: true,
    })
  })

  it("o link do Explorar com ?grupo= vira o grupo e sai no endereço", () => {
    expect(urlComFiltros("/negocios", { ...FILTROS_DE_NEGOCIOS_VAZIOS, grupo: "reparos" })).toBe(
      "/negocios?grupo=reparos",
    )
    expect(buscaComFiltros({ ...FILTROS_DE_NEGOCIOS_VAZIOS, grupo: "reparos" })).toBe(
      "?grupo=reparos",
    )
  })
})

describe("recorte que o servidor aceita", () => {
  it("a categoria vai sozinha para a consulta; grupo de um código vira a categoria dele", () => {
    expect(
      categoriaDaConsulta({
        q: "",
        categoria: "pets",
        grupo: null,
        salvo: false,
      }),
    ).toBe("pets")
    expect(categoriaDaConsulta({ q: "", categoria: null, grupo: "saude", salvo: false })).toBe(
      "saude_e_bem_estar",
    )
    expect(
      categoriaDaConsulta({ q: "", categoria: null, grupo: "reparos", salvo: false }),
    ).toBeNull()
    expect(categoriaDaConsulta({ q: "", categoria: null, grupo: null, salvo: false })).toBeNull()
  })

  it("grupo com dois códigos filtra no cliente pelos dois códigos", () => {
    const lista = [
      resumo({ id: "n1", nome: "Ar-Condicionado", categoria: "assistencia_tecnica" }),
      resumo({ id: "n2", nome: "Pintura", categoria: "casa_e_reformas" }),
      resumo({ id: "n3", nome: "Passeio", categoria: "pets" }),
    ]
    const filtrados = filtrarNegocios(lista, {
      q: "",
      categoria: null,
      grupo: "reparos",
      salvo: false,
    })
    expect(filtrados.map((n) => n.id)).toEqual(["n1", "n2"])
  })

  it("filtra por salvos e por busca, mantendo a ordem recebida", () => {
    const lista = [
      resumo({ id: "n1", nome: "Alfa", salvo: true }),
      resumo({ id: "n2", nome: "Beta", salvo: false }),
      resumo({ id: "n3", nome: "Alfa Gás", salvo: true }),
    ]
    const salvos = filtrarNegocios(lista, { q: "", categoria: null, grupo: null, salvo: true })
    expect(salvos.map((n) => n.id)).toEqual(["n1", "n3"])
    const busca = filtrarNegocios(lista, { q: "alfa", categoria: null, grupo: null, salvo: false })
    expect(busca.map((n) => n.id)).toEqual(["n1", "n3"])
    const buscaVazia = filtrarNegocios(lista, {
      q: "palavra que não existe",
      categoria: null,
      grupo: null,
      salvo: false,
    })
    expect(buscaVazia).toEqual([])
  })

  it("tem filtro ativo só quando algum recorte está ligado", () => {
    expect(temFiltroAtivo(FILTROS_DE_NEGOCIOS_VAZIOS)).toBe(false)
    expect(temFiltroAtivo({ ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "   " })).toBe(false)
    expect(temFiltroAtivo({ ...FILTROS_DE_NEGOCIOS_VAZIOS, salvo: true })).toBe(true)
    expect(temFiltroAtivo({ ...FILTROS_DE_NEGOCIOS_VAZIOS, grupo: "reparos" })).toBe(true)
  })
})

describe("paginação da lista", () => {
  it("junta páginas sem repetir id e ordena por nome", () => {
    const juntada = juntarNegocios([
      pagina({
        negocios: [resumo({ id: "b", nome: "Zebra" }), resumo({ id: "a", nome: "Alfa" })],
        proximo: "cursor-2",
      }),
      pagina({
        negocios: [resumo({ id: "a", nome: "Alfa" }), resumo({ id: "c", nome: "Médio" })],
        proximo: "cursor-3",
      }),
      pagina({ negocios: [resumo({ id: "d", nome: "Brisa" })], proximo: null }),
    ])
    expect(juntada?.negocios.map((n) => n.nome)).toEqual(["Alfa", "Brisa", "Médio", "Zebra"])
    expect(juntada?.negocios.map((n) => n.id)).toEqual(["a", "d", "c", "b"])
    expect(juntada?.proximo).toBeNull()
  })

  it("a página seguinte mantém o próximo cursor da última página compatível", () => {
    const juntada = juntarNegocios([
      pagina({ negocios: [resumo({ id: "a", nome: "Alfa" })], proximo: "cursor-2" }),
    ])
    expect(juntada?.proximo).toBe("cursor-2")
  })

  it("página de outra cidade não é somada: só vale a primeira (negativo)", () => {
    const juntada = juntarNegocios([
      pagina({ negocios: [resumo({ id: "a", nome: "Alfa" })], proximo: "cursor-2" }),
      pagina({
        cidade: "Outra Cidade",
        negocios: [resumo({ id: "x", nome: "Forasteiro" })],
        proximo: "cursor-3",
      }),
    ])
    expect(juntada?.negocios.map((n) => n.id)).toEqual(["a"])
    expect(juntada?.proximo).toBe("cursor-2")
  })

  it("sem páginas não há lista", () => {
    expect(juntarNegocios([])).toBeNull()
  })
})
