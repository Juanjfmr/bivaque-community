import { describe, expect, it } from "vitest"

import {
  FILTROS_DA_URL_PADRAO,
  filtrosParaUrl,
  lerFiltrosDaUrl,
  mesclarFiltrosNaUrl,
  mudarFiltroNaUrl,
} from "@/src/mercado/filtros-url"

/**
 * A leitura/escrita de filtros na URL do Mercado (LAN-F06). O que importa:
 * link antigo com filtro é lido de verdade, valor torto não inventa filtro, e
 * filtro virando padrão some do endereço em vez de deixar `?=null` para trás.
 */

describe("lerFiltrosDaUrl", () => {
  it("sem busca são os padrões", () => {
    expect(lerFiltrosDaUrl({})).toEqual(FILTROS_DA_URL_PADRAO)
  })

  it("lê o link antigo de imóveis (q, tipo em inglês, quartos, valor_max em reais, página)", () => {
    const filtros = lerFiltrosDaUrl({
      q: "  vista pro rio ",
      tipo: "apartment",
      quartos: "2",
      valor_max: "4000",
      pagina: "3",
    })
    expect(filtros).toEqual({
      q: "vista pro rio",
      bairro: "",
      tipoNegocio: null,
      tipoImovel: "apartamento",
      quartos: 2,
      valorMaxReais: 4000,
      precoMinCents: null,
      precoMaxCents: null,
      colecao: null,
      mes: "",
      pagina: 3,
    })
  })

  it("lê o link do alerta: bairro e negócio entram no filtro (RUN-171)", () => {
    const filtros = lerFiltrosDaUrl({
      bairro: " Águas Claras ",
      tipo_negocio: "sale",
      valor_max: "2500",
      quartos: "2",
    })
    expect(filtros).toMatchObject({
      bairro: "Águas Claras",
      tipoNegocio: "sale",
      valorMaxReais: 2500,
      quartos: 2,
    })
    expect(lerFiltrosDaUrl({ tipo_negocio: "doacao" }).tipoNegocio).toBeNull()
  })

  it("lê a faixa de preço do desapego em centavos, como a web antiga gravava", () => {
    const filtros = lerFiltrosDaUrl({ preco_min: "10000", preco_max: "99900" })
    expect(filtros.precoMinCents).toBe(10000)
    expect(filtros.precoMaxCents).toBe(99900)
  })

  it("casa na grafia da tela, e tipo desconhecido vira todos sem quebrar o resto", () => {
    expect(lerFiltrosDaUrl({ tipo: "casa", q: "x" }).tipoImovel).toBe("casa")
    expect(lerFiltrosDaUrl({ tipo: "studio", q: "x" })).toMatchObject({
      tipoImovel: "todos",
      q: "x",
    })
  })

  it.each([
    ["quartos torto", { quartos: "muitos" }, { quartos: 0 }],
    ["quartos negativo", { quartos: "-2" }, { quartos: 0 }],
    ["pagina zero", { pagina: "0" }, { pagina: 1 }],
    ["pagina textual", { pagina: "abc" }, { pagina: 1 }],
    [
      "valores já numéricos do parser do roteador",
      { quartos: 3, pagina: 2 },
      { quartos: 3, pagina: 2 },
    ],
    ["lista repetida (chave duplicada)", { q: ["mesa", "outra"] }, { q: "" }],
  ])("%s não inventa filtro", (_motivo, busca, esperado) => {
    expect(lerFiltrosDaUrl(busca)).toMatchObject(esperado)
  })
})

describe("escrever filtros na URL", () => {
  it("valores padrão viram remoção, não `null` literal", () => {
    expect(
      filtrosParaUrl({ q: "", tipoImovel: "todos", quartos: 0, valorMaxReais: null, pagina: 1 }),
    ).toEqual({ q: null, tipo: null, quartos: null, valor_max: null, pagina: null })
  })

  it("valores ativos viram as chaves dos links antigos", () => {
    expect(
      filtrosParaUrl({ q: "mesa", tipoImovel: "casa", quartos: 2, valorMaxReais: 4000, pagina: 2 }),
    ).toEqual({ q: "mesa", tipo: "casa", quartos: 2, valor_max: 4000, pagina: 2 })
  })

  it("bairro, negócio e faixa de centavos também voltam ao endereço", () => {
    expect(filtrosParaUrl({ bairro: "Centro", tipoNegocio: "rent", precoMinCents: 10000 })).toEqual(
      { bairro: "Centro", tipo_negocio: "rent", preco_min: 10000 },
    )
    // Remover o filtro apaga a chave em vez de gravar `null` literal.
    expect(
      mesclarFiltrosNaUrl(
        { bairro: "Centro", tipo_negocio: "rent", preco_min: "10000" },
        filtrosParaUrl({ bairro: "", tipoNegocio: null, precoMinCents: null }),
      ),
    ).toEqual({})
  })

  it("merge grava o novo e apaga o que voltou ao padrão, preservando o resto", () => {
    const atual = { q: "mesa", tipo: "apartamento", preco_min: "10000" }
    expect(mesclarFiltrosNaUrl(atual, filtrosParaUrl({ tipoImovel: "todos", quartos: 3 }))).toEqual(
      {
        q: "mesa",
        preco_min: "10000",
        quartos: 3,
      },
    )
  })

  it("limpar o filtro de texto remove q do endereço, preservando o resto", () => {
    expect(mesclarFiltrosNaUrl({ q: "mesa", tipo: "casa" }, filtrosParaUrl({ q: "" }))).toEqual({
      tipo: "casa",
    })
  })

  it("roda de volta o que escreveu", () => {
    const busca = mesclarFiltrosNaUrl({}, filtrosParaUrl({ q: "sofá", tipoImovel: "apartamento" }))
    expect(lerFiltrosDaUrl(busca)).toMatchObject({ q: "sofá", tipoImovel: "apartamento" })
  })
})

describe("mudarFiltroNaUrl", () => {
  it("trocar filtro zera a página: o cursor antigo não vale para o novo filtro", () => {
    const atual = { q: "mesa", pagina: 3 }
    expect(mudarFiltroNaUrl(atual, { q: "sofá" })).toEqual({ q: "sofá" })
    expect(mudarFiltroNaUrl({ pagina: "5", tipo: "casa" }, { quartos: 2 })).toEqual({
      tipo: "casa",
      quartos: 2,
    })
  })

  it("página explícita no patch (a paginação da tela) vence a volta", () => {
    expect(mudarFiltroNaUrl({ q: "mesa", pagina: 2 }, { pagina: 3 })).toEqual({
      q: "mesa",
      pagina: 3,
    })
  })

  it("voltar ao padrão remove a chave em vez de deixar null literal", () => {
    expect(mudarFiltroNaUrl({ q: "mesa", pagina: 2 }, { q: "" })).toEqual({})
  })
})

describe("coleção Mudança na URL (V1-005)", () => {
  it("lê a coleção e o mês MM/AAAA", () => {
    expect(lerFiltrosDaUrl({ colecao: "mudanca", mes: "05/2027" })).toMatchObject({
      colecao: "mudanca",
      mes: "05/2027",
    })
    expect(lerFiltrosDaUrl({ colecao: " MUDANCA " }).colecao).toBe("mudanca")
  })

  it("mês com dia, ISO, fora do calendário ou sem a coleção é ignorado", () => {
    for (const mes of [
      "15/05/2027",
      "2027-05-15",
      "2027-05",
      "13/2027",
      "00/2027",
      "5/2027",
      "x",
    ]) {
      expect(lerFiltrosDaUrl({ colecao: "mudanca", mes }).mes).toBe("")
    }
    expect(lerFiltrosDaUrl({ mes: "05/2027" }).mes).toBe("")
  })

  it("coleção desconhecida volta a todos os desapegos", () => {
    expect(lerFiltrosDaUrl({ colecao: "outra", mes: "05/2027" })).toMatchObject({
      colecao: null,
      mes: "",
    })
  })

  it("escreve na URL e some quando volta ao padrão", () => {
    expect(filtrosParaUrl({ colecao: "mudanca", mes: "05/2027" })).toMatchObject({
      colecao: "mudanca",
      mes: "05/2027",
    })
    const limpo = filtrosParaUrl({ colecao: null, mes: "" })
    expect(limpo["colecao"]).toBeNull()
    expect(limpo["mes"]).toBeNull()
  })

  it("trocar de coleção zera a página", () => {
    const busca = mudarFiltroNaUrl({ colecao: "mudanca", pagina: "4" }, { mes: "05/2027" })
    expect(busca["pagina"]).toBeUndefined()
    expect(busca["colecao"]).toBe("mudanca")
    expect(busca["mes"]).toBe("05/2027")
  })
})
