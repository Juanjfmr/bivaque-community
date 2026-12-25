import { describe, expect, it } from "vitest"
import {
  destinoDeVoltaDaPergunta,
  FILTROS_DA_COMUNIDADE_PADRAO,
  lerFiltrosDaComunidade,
  urlDaComunidade,
} from "@/src/perguntas/filtros"

/**
 * Os filtros da Comunidade moram na URL: filtro da lista, aba (quando houver
 * Desapegos) e busca. O endereço é a fonte da verdade ao voltar de uma pergunta.
 */

describe("filtros da Comunidade na URL", () => {
  it("sem parâmetro é Perguntas, precisam de ajuda e sem busca", () => {
    expect(lerFiltrosDaComunidade("")).toEqual(FILTROS_DA_COMUNIDADE_PADRAO)
    expect(lerFiltrosDaComunidade({})).toEqual(FILTROS_DA_COMUNIDADE_PADRAO)
  })

  it("lê filtro, busca e aba do endereço", () => {
    expect(lerFiltrosDaComunidade("?aba=perguntas&filtro=minhas&q=+pediatra+infantil+")).toEqual({
      aba: "perguntas",
      filtro: "minhas",
      topico: "",
      q: "pediatra infantil",
    })
    expect(lerFiltrosDaComunidade({ filtro: "resolvidas", q: "escola" }).filtro).toBe("resolvidas")
  })

  it("filtro desconhecido ou torto não inventa filtro (negativo)", () => {
    expect(lerFiltrosDaComunidade("?filtro=recentes").filtro).toBe("ajuda")
    expect(lerFiltrosDaComunidade("?filtro=").filtro).toBe("ajuda")
    expect(lerFiltrosDaComunidade({ filtro: 42 }).filtro).toBe("ajuda")
    expect(lerFiltrosDaComunidade({ q: 42 }).q).toBe("")
    expect(lerFiltrosDaComunidade({ q: ["a", "b"] }).q).toBe("")
  })

  it("o assunto escolhido vai para o endereço; assunto que não existe é ignorado", () => {
    const url = urlDaComunidade({ aba: "perguntas", filtro: "ajuda", topico: "educacao", q: "" })
    expect(url).toBe("/comunidade?topico=educacao")
    expect(lerFiltrosDaComunidade("?topico=educacao").topico).toBe("educacao")
    expect(lerFiltrosDaComunidade("?topico=inventado").topico).toBe("")
    expect(lerFiltrosDaComunidade({ topico: 42 }).topico).toBe("")
  })

  it("Desapegos só aparece quando a tela dele existe; sem ela, o link cai em Perguntas", () => {
    expect(lerFiltrosDaComunidade("?aba=desapegos").aba).toBe("perguntas")
    expect(lerFiltrosDaComunidade("?aba=desapegos", true).aba).toBe("desapegos")
    expect(lerFiltrosDaComunidade("?aba=perguntas", true).aba).toBe("perguntas")
    expect(lerFiltrosDaComunidade("?aba=outra", true).aba).toBe("perguntas")
  })

  it("o padrão some do endereço; o que está ativo volta e é lido de novo", () => {
    expect(urlDaComunidade(FILTROS_DA_COMUNIDADE_PADRAO)).toBe("/comunidade")
    const url = urlDaComunidade({
      aba: "perguntas",
      filtro: "resolvidas",
      topico: "",
      q: "oficina",
    })
    expect(url).toBe("/comunidade?filtro=resolvidas&q=oficina")
    expect(lerFiltrosDaComunidade(url.slice("/comunidade".length))).toEqual({
      aba: "perguntas",
      filtro: "resolvidas",
      topico: "",
      q: "oficina",
    })
    expect(urlDaComunidade({ aba: "desapegos", filtro: "ajuda", topico: "", q: "" })).toBe(
      "/comunidade?aba=desapegos",
    )
  })
})

describe("Voltar de uma pergunta", () => {
  it("preserva a lista com os filtros e a busca", () => {
    const origem = "/comunidade?filtro=minhas&q=pediatra"
    expect(destinoDeVoltaDaPergunta(origem)).toBe(origem)
    expect(destinoDeVoltaDaPergunta("/comunidade")).toBe("/comunidade")
    expect(destinoDeVoltaDaPergunta("/perguntar")).toBe("/perguntar")
  })

  it("origem estranha não vira redirecionamento para fora (negativo)", () => {
    expect(destinoDeVoltaDaPergunta("https://exemplo.test/x")).toBe("/comunidade")
    expect(destinoDeVoltaDaPergunta("//exemplo.test")).toBe("/comunidade")
    expect(destinoDeVoltaDaPergunta("/comunidadeX")).toBe("/comunidade")
    expect(destinoDeVoltaDaPergunta("/comunidade/../negocios")).toBe("/comunidade")
    expect(destinoDeVoltaDaPergunta("/negocios")).toBe("/comunidade")
    expect(destinoDeVoltaDaPergunta(undefined)).toBe("/comunidade")
    expect(destinoDeVoltaDaPergunta(7)).toBe("/comunidade")
  })
})
