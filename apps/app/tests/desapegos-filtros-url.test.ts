import { describe, expect, it } from "vitest"
import {
  contarFiltrosAtivos,
  FILTROS_DOS_DESAPEGOS_VAZIOS,
  filtrosParaConsulta,
  lerFiltrosDosDesapegos,
  lerFiltrosDosDesapegosDaOrigem,
  limparFiltrosDosDesapegos,
  urlDosDesapegos,
} from "@/src/desapegos/filtros-url"

function parametrosDe(url: string): URLSearchParams {
  return new URL(url, "https://bivaque.invalid").searchParams
}

describe("lerFiltrosDosDesapegos", () => {
  it("sem parâmetro é o padrão da aba Desapegos", () => {
    expect(lerFiltrosDosDesapegos("")).toEqual(FILTROS_DOS_DESAPEGOS_VAZIOS)
    expect(lerFiltrosDosDesapegos("?")).toEqual(FILTROS_DOS_DESAPEGOS_VAZIOS)
    expect(lerFiltrosDosDesapegos({})).toEqual(FILTROS_DOS_DESAPEGOS_VAZIOS)
  })

  it("lê busca, categoria, condições repetidas, doação, bairro, faixa e ordem", () => {
    const daUrl = lerFiltrosDosDesapegos(
      "?aba=desapegos&q=+sof%C3%A1+&categoria=casa_moveis&condicao=used&condicao=new" +
        "&doacao=1&bairro=+Centro+&preco_min=0&preco_max=150000&ordem=price_asc",
    )
    expect(daUrl).toEqual({
      q: "sofá",
      categoria: "casa_moveis",
      condicoes: ["new", "used"],
      somenteDoacao: true,
      bairro: "Centro",
      precoMinCents: 0,
      precoMaxCents: 150000,
      ordem: "price_asc",
    })
    const doObjeto = lerFiltrosDosDesapegos({
      q: "mesa",
      categoria: "eletronicos",
      condicao: ["used", "new", "used"],
      doacao: false,
      bairro: "Flores",
      preco_min: "5000",
      preco_max: 0,
      ordem: "price_desc",
    })
    expect(doObjeto).toMatchObject({
      q: "mesa",
      categoria: "eletronicos",
      condicoes: ["new", "used"],
      somenteDoacao: false,
      bairro: "Flores",
      precoMinCents: 5000,
      precoMaxCents: 0,
      ordem: "price_desc",
    })
  })

  it("q=1e2 continua texto, nunca vira número, nem com as aspas do roteador", () => {
    expect(lerFiltrosDosDesapegos("?q=1e2").q).toBe("1e2")
    expect(lerFiltrosDosDesapegos("?q=%221e2%22").q).toBe("1e2")
    expect(lerFiltrosDosDesapegos({ q: "1e2" }).q).toBe("1e2")
  })

  it("valores inválidos são ignorados em vez de inventar filtro", () => {
    const lidos = lerFiltrosDosDesapegos(
      "?categoria=carro&condicao=novo,quebrado&doacao=2&preco_min=-1&preco_max=1.5" +
        "&ordem=barato&bairro=" +
        "x".repeat(100),
    )
    expect(lidos.categoria).toBeNull()
    expect(lidos.condicoes).toEqual([])
    expect(lidos.somenteDoacao).toBe(false)
    expect(lidos.precoMinCents).toBeNull()
    expect(lidos.precoMaxCents).toBeNull()
    expect(lidos.ordem).toBe("recent")
    expect(lidos.bairro).toHaveLength(80)
    expect(lerFiltrosDosDesapegos({ categoria: 42, condicao: 7, doacao: "sim" })).toEqual(
      FILTROS_DOS_DESAPEGOS_VAZIOS,
    )
    expect(lerFiltrosDosDesapegos({ preco_min: true, preco_max: {} }).precoMaxCents).toBeNull()
    expect(lerFiltrosDosDesapegos(`?q=${"a".repeat(200)}`).q).toHaveLength(120)
  })

  it("zero na faixa de preço é valor válido e não se perde", () => {
    const lidos = lerFiltrosDosDesapegos({ preco_min: "0", preco_max: 0 })
    expect(lidos.precoMinCents).toBe(0)
    expect(lidos.precoMaxCents).toBe(0)
    const url = urlDosDesapegos(lidos)
    expect(parametrosDe(url).get("preco_min")).toBe("0")
    expect(parametrosDe(url).get("preco_max")).toBe("0")
    expect(lerFiltrosDosDesapegos(url.slice(url.indexOf("?")))).toEqual(lidos)
  })

  it("condição separada por vírgula no link antigo também vale", () => {
    expect(lerFiltrosDosDesapegos({ condicao: "new,used" }).condicoes).toEqual(["new", "used"])
  })
})

describe("urlDosDesapegos", () => {
  it("o padrão é só a aba; o que está ativo aparece e volta igual", () => {
    expect(urlDosDesapegos(FILTROS_DOS_DESAPEGOS_VAZIOS)).toBe("/comunidade?aba=desapegos")
    const filtros = {
      q: "sofá",
      categoria: "casa_moveis" as const,
      condicoes: ["new", "used"] as const,
      somenteDoacao: true,
      bairro: "Centro",
      precoMinCents: 0,
      precoMaxCents: 150000,
      ordem: "price_asc" as const,
    }
    const url = urlDosDesapegos(filtros)
    expect(url.startsWith("/comunidade?")).toBe(true)
    const parametros = parametrosDe(url)
    expect(parametros.get("aba")).toBe("desapegos")
    expect(parametros.get("q")).toBe("sofá")
    expect(parametros.get("categoria")).toBe("casa_moveis")
    expect(parametros.getAll("condicao")).toEqual(["new", "used"])
    expect(parametros.get("doacao")).toBe("1")
    expect(parametros.get("bairro")).toBe("Centro")
    expect(parametros.get("preco_min")).toBe("0")
    expect(parametros.get("preco_max")).toBe("150000")
    expect(parametros.get("ordem")).toBe("price_asc")
    expect(lerFiltrosDosDesapegos(url.slice("/comunidade".length))).toEqual(filtros)
  })

  it("ordem Recentes não vira parâmetro e busca vazia some do endereço", () => {
    const url = urlDosDesapegos({ ...FILTROS_DOS_DESAPEGOS_VAZIOS, q: "   ", ordem: "recent" })
    expect(url).toBe("/comunidade?aba=desapegos")
  })
})

describe("filtros da origem lateral", () => {
  it("lê os filtros do endereço de origem da lista", () => {
    const origem = "/comunidade?aba=desapegos&categoria=esporte&q=bike&preco_max=0"
    expect(lerFiltrosDosDesapegosDaOrigem(origem)).toMatchObject({
      categoria: "esporte",
      q: "bike",
      precoMaxCents: 0,
    })
  })

  it("origem estranha ou externa cai no padrão", () => {
    for (const origem of [
      undefined,
      7,
      "https://exemplo.test/comunidade?categoria=esporte",
      "//exemplo.test/comunidade",
      "/negocios?categoria=esporte",
      "/comunidadex?categoria=esporte",
      "javascript:alert(1)",
    ]) {
      expect(lerFiltrosDosDesapegosDaOrigem(origem)).toEqual(FILTROS_DOS_DESAPEGOS_VAZIOS)
    }
  })
})

describe("contagem, limpeza e consulta", () => {
  it("conta cada critério ativo uma vez; busca e ordem não contam", () => {
    expect(contarFiltrosAtivos(FILTROS_DOS_DESAPEGOS_VAZIOS)).toBe(0)
    const cheio = {
      ...FILTROS_DOS_DESAPEGOS_VAZIOS,
      q: "mesa",
      ordem: "price_desc" as const,
      categoria: "casa_moveis" as const,
      condicoes: ["new", "used"] as const,
      somenteDoacao: true,
      bairro: "Centro",
      precoMinCents: 0,
      precoMaxCents: 0,
    }
    expect(contarFiltrosAtivos(cheio)).toBe(5)
    expect(
      contarFiltrosAtivos({ ...cheio, condicoes: [], precoMinCents: null, precoMaxCents: null }),
    ).toBe(3)
  })

  it("limpar tira os critérios e preserva a busca e a ordem", () => {
    const filtros = {
      ...FILTROS_DOS_DESAPEGOS_VAZIOS,
      q: "sofá",
      ordem: "price_asc" as const,
      categoria: "casa_moveis" as const,
      condicoes: ["used"] as const,
      somenteDoacao: true,
      bairro: "Centro",
      precoMinCents: 1000,
    }
    expect(limparFiltrosDosDesapegos(filtros)).toEqual({
      ...FILTROS_DOS_DESAPEGOS_VAZIOS,
      q: "sofá",
      ordem: "price_asc",
    })
  })

  it("a consulta ao servidor leva só o que está ativo e nunca descarta zero", () => {
    expect(filtrosParaConsulta(FILTROS_DOS_DESAPEGOS_VAZIOS)).toEqual({
      tipo: "item",
      ordem: "recent",
    })
    const consulta = filtrosParaConsulta({
      q: "sofá",
      categoria: "casa_moveis",
      condicoes: ["new", "used"],
      somenteDoacao: true,
      bairro: "Centro",
      precoMinCents: 0,
      precoMaxCents: 0,
      ordem: "price_desc",
    })
    expect(consulta).toEqual({
      tipo: "item",
      ordem: "price_desc",
      q: "sofá",
      bairro: "Centro",
      categoria: "casa_moveis",
      condicoes: ["new", "used"],
      somenteDoacao: true,
      precoMinCents: 0,
      precoMaxCents: 0,
    })
    expect("condicoes" in filtrosParaConsulta(FILTROS_DOS_DESAPEGOS_VAZIOS)).toBe(false)
    expect("somenteDoacao" in filtrosParaConsulta(FILTROS_DOS_DESAPEGOS_VAZIOS)).toBe(false)
  })
})
