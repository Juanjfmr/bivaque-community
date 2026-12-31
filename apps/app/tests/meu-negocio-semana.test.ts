import { afterEach, describe, expect, it, vi } from "vitest"
import { lerMinhaFicha } from "../lib/dados/negocios"
import {
  alternarDiaInteiro,
  alternarPausa,
  erroDosTurnos,
  maisUmTurno,
  marcarDia,
  paraSemana,
  textoDosTurnos,
  turnosDaSemana,
} from "../src/meu-negocio/semana"

afterEach(() => vi.unstubAllGlobals())

const SEMANA = { 1: [[480, 1080]], 2: [[480, 1080]], 6: [[480, 720]] } as const

describe("dias e horas no editor", () => {
  it("junta os dias iguais, vai e volta", () => {
    const turnos = turnosDaSemana(SEMANA, true)
    expect(turnos.map((turno) => turno.dias)).toEqual([[1, 2], [6]])
    expect(paraSemana(turnos)).toEqual(SEMANA)
  })
  it("página em branco sugere seg a sex; quem já escreveu começa sem dia (negativo)", () => {
    expect(textoDosTurnos(turnosDaSemana(null, false))).toBe("Seg a sex, 8h às 18h")
    const comTexto = turnosDaSemana(null, true)
    expect(paraSemana(comTexto)).toBeNull()
    expect(erroDosTurnos(comTexto)).toBeNull()
  })
  it("um dia só fica em um horário", () => {
    const dois = maisUmTurno(turnosDaSemana(null, false))
    expect(dois[1]).toEqual({ dias: [6], faixas: [[480, 720]] })
    const mudou = marcarDia(dois, 1, 5)
    expect(mudou.map((turno) => turno.dias)).toEqual([
      [1, 2, 3, 4],
      [6, 5],
    ])
  })
  it("almoço e 24 horas ligam e desligam", () => {
    const [turno] = turnosDaSemana(SEMANA, true)
    if (turno === undefined) throw new Error("sem turno")
    const comAlmoco = alternarPausa(turno)
    expect(comAlmoco.faixas).toEqual([
      [480, 720],
      [780, 1080],
    ])
    expect(alternarPausa(comAlmoco)).toEqual(turno)
    const inteiro = alternarDiaInteiro(turno)
    expect(textoDosTurnos([inteiro])).toBe("Seg e ter, 24 horas")
    expect(alternarDiaInteiro(inteiro).faixas).toEqual([[480, 1080]])
  })
  it("recusa hora fora de ordem e horário sem dia; atravessar a meia-noite vale", () => {
    const com = (...faixas: [number, number][]) => erroDosTurnos([{ dias: [1], faixas }])
    expect(com([480, 480])).not.toBeNull()
    expect(com([480, 780], [720, 1080])).not.toBeNull()
    expect(com([1080, 120])).toBeNull()
    expect(erroDosTurnos([...turnosDaSemana(SEMANA, true), { dias: [], faixas: [[0, 60]] }])).toBe(
      "Marque pelo menos um dia em cada horário.",
    )
  })
  it("escreve o texto da página", () => {
    expect(
      textoDosTurnos([
        {
          dias: [5, 1, 3],
          faixas: [
            [480, 720],
            [810, 1080],
          ],
        },
        { dias: [0, 6], faixas: [[480, 720]] },
      ]),
    ).toBe("Seg, qua e sex, 8h às 12h e 13h30 às 18h; sáb e dom, 8h às 12h")
  })
  it("a ficha lida traz os dias salvos: salvar outra coisa não pode apagá-los", async () => {
    const negocio = {
      id: "n",
      nome: "Bolos",
      categoria: "alimentacao",
      categoriaNome: "Alimentação",
      descricao: null,
      servicos: [],
      fotos: [],
      horario: "Seg",
      semana: { "1": [[480, 1080]] },
      bairros: [],
    }
    vi.stubGlobal("fetch", async () =>
      Response.json({ negocio, categorias: [], tipoDaConta: "membro" }),
    )
    expect((await lerMinhaFicha()).ficha?.semana).toEqual({ 1: [[480, 1080]] })
  })
})
