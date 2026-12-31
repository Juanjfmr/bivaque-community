import { describe, expect, it } from "vitest"
import { abertoAgora, fusoDaUf, type HorarioSemanal, lerHorarioSemanal } from "./horario"

const fuso = "America/Manaus" // UTC-4
// 2026-12-31 é quinta-feira (dia 4).
const as = (hora: string) => new Date(`2026-12-31T${hora}:00-04:00`)

describe("abertoAgora", () => {
  const comIntervalo: HorarioSemanal = {
    4: [
      [480, 720],
      [840, 1080],
    ],
  }
  it("abre na faixa e fecha no intervalo", () => {
    expect(abertoAgora(comIntervalo, as("08:00"), fuso)).toBe(true)
    expect(abertoAgora(comIntervalo, as("12:00"), fuso)).toBe(false)
    expect(abertoAgora(comIntervalo, as("15:00"), fuso)).toBe(true)
    expect(abertoAgora(comIntervalo, as("18:00"), fuso)).toBe(false)
  })
  it("fica fechado no dia sem faixa", () => {
    expect(abertoAgora({ 1: [[0, 1440]] }, as("10:00"), fuso)).toBe(false)
  })
  it("atravessa a meia-noite", () => {
    expect(abertoAgora({ 3: [[1080, 120]] }, as("01:00"), fuso)).toBe(true)
    expect(abertoAgora({ 3: [[1080, 120]] }, as("02:00"), fuso)).toBe(false)
    expect(abertoAgora({ 4: [[1080, 120]] }, as("23:30"), fuso)).toBe(true)
    expect(abertoAgora({ 4: [[1080, 120]] }, as("01:00"), fuso)).toBe(false)
  })
  it("usa o fuso da cidade, não o da máquina", () => {
    const h: HorarioSemanal = { 4: [[540, 600]] }
    expect(abertoAgora(h, as("09:30"), fuso)).toBe(true)
    expect(abertoAgora(h, as("09:30"), "America/Sao_Paulo")).toBe(false)
  })
})

describe("lerHorarioSemanal", () => {
  it("aceita faixas válidas e trata vazio como não informado", () => {
    expect(lerHorarioSemanal({ "1": [[480, 1080]] })).toEqual({ 1: [[480, 1080]] })
    expect(lerHorarioSemanal({})).toBeNull()
    expect(lerHorarioSemanal(null)).toBeNull()
  })
  it("recusa o que o banco recusa", () => {
    for (const ruim of [
      [],
      "8h",
      { "7": [[0, 60]] },
      { "1": [] },
      { "1": [[60, 60]] },
      { "1": [[1440, 60]] },
      { "1": [[0, 1441]] },
      { "1": [[0.5, 60]] },
      { "1": [[0, 60, 90]] },
    ])
      expect(lerHorarioSemanal(ruim)).toBeUndefined()
  })
  it("acha o fuso pela UF", () => {
    expect(fusoDaUf("AM")).toBe("America/Manaus")
    expect(fusoDaUf("RJ")).toBe("America/Sao_Paulo")
  })
})
