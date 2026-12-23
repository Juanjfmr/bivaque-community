import { beforeEach, describe, expect, it } from "vitest"
import {
  guardarRolagem,
  guardarRolagemDaPagina,
  lerRolagem,
  limparRolagens,
} from "@/src/navegacao/rolagem"
import {
  guardarRolagemDaColuna,
  lerRolagemDaColuna,
  lerTopoDaLista,
  limparRolagensDaColuna,
  transferirRolagemDaColunaParaPagina,
  transferirRolagemDaPaginaParaColuna,
} from "@/src/navegacao/rolagem-coluna"

beforeEach(() => {
  limparRolagens()
  limparRolagensDaColuna()
})

describe("rolagem de cada coluna", () => {
  it("guarda e devolve onde a coluna parou", () => {
    guardarRolagemDaColuna("perguntas:escopo|/comunidade", 320)
    guardarRolagemDaColuna("pergunta:p1", 140)
    expect(lerRolagemDaColuna("perguntas:escopo|/comunidade")).toBe(320)
    expect(lerRolagemDaColuna("pergunta:p1")).toBe(140)
  })

  it("uma coluna não lê a rolagem da outra (negativo)", () => {
    guardarRolagemDaColuna("perguntas:escopo|/comunidade", 320)
    expect(lerRolagemDaColuna("pergunta:p1")).toBe(0)
    expect(lerRolagemDaColuna("desapegos-grade:escopo|/comunidade")).toBe(0)
  })

  it("zero ou negativo apaga a posição guardada", () => {
    guardarRolagemDaColuna("pergunta:p1", 140)
    guardarRolagemDaColuna("pergunta:p1", 0)
    expect(lerRolagemDaColuna("pergunta:p1")).toBe(0)
    guardarRolagemDaColuna("pergunta:p1", 90)
    guardarRolagemDaColuna("pergunta:p1", -10)
    expect(lerRolagemDaColuna("pergunta:p1")).toBe(0)
  })

  it("a fonte da rolagem da lista é escolhida pela disposição (coluna no computador, página no celular)", () => {
    expect(lerTopoDaLista(true, { scrollTop: 140 }, { scrollTop: 300 })).toBe(140)
    expect(lerTopoDaLista(true, null, { scrollTop: 300 })).toBe(0)
    // No celular a coluna existe no DOM com rolagem 0 e não pode esconder a página (negativo).
    expect(lerTopoDaLista(false, { scrollTop: 0 }, { scrollTop: 220 })).toBe(220)
    expect(lerTopoDaLista(false, null, null)).toBe(0)
  })

  it("não confunde a rolagem da página com a da coluna", () => {
    guardarRolagem("/comunidade", 500)
    guardarRolagemDaColuna("/comunidade", 120)
    expect(lerRolagem("/comunidade")).toBe(500)
    expect(lerRolagemDaColuna("/comunidade")).toBe(120)
  })

  it("limpar tudo apaga as duas memórias", () => {
    guardarRolagem("/comunidade", 500)
    guardarRolagemDaColuna("pergunta:p1", 120)
    limparRolagens()
    limparRolagensDaColuna()
    expect(lerRolagem("/comunidade")).toBe(0)
    expect(lerRolagemDaColuna("pergunta:p1")).toBe(0)
  })
})

describe("cruzar o corte entre uma coluna e colunas", () => {
  beforeEach(() => {
    limparRolagens()
    limparRolagensDaColuna()
  })

  it("leva a rolagem da página para a coluna e de volta nos dois sentidos", () => {
    guardarRolagem("/comunidade", 180)
    expect(transferirRolagemDaPaginaParaColuna("perguntas:recorte", "/comunidade")).toBe(180)
    expect(lerRolagemDaColuna("perguntas:recorte")).toBe(180)

    guardarRolagemDaColuna("perguntas:recorte", 260)
    expect(transferirRolagemDaColunaParaPagina("perguntas:recorte")).toBe(260)
  })

  it("a main em colunas não grava zero por cima da posição guardada", () => {
    guardarRolagem("/comunidade", 180)
    guardarRolagemDaPagina("/comunidade", 0, true)
    expect(lerRolagem("/comunidade")).toBe(180)
    guardarRolagemDaPagina("/comunidade", 220, false)
    expect(lerRolagem("/comunidade")).toBe(220)
  })

  it("coluna sem posição guardada começa no topo (negativo)", () => {
    expect(transferirRolagemDaColunaParaPagina("pergunta:p9")).toBe(0)
  })
})
