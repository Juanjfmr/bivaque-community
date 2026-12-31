import { describe, expect, it } from "vitest"
import {
  fusoDaUf,
  type HorarioSemanal,
  horarioJaServe,
  lerHorarioSemanal,
  minutosAteFechar,
  situacaoDoHorario,
} from "./horario"

const fuso = "America/Manaus" // UTC-4
// 2026-12-31 é quinta-feira (dia 4).
const as = (hora: string) => new Date(`2026-12-31T${hora}:00-04:00`)

const abertoAgora = (h: HorarioSemanal, agora: Date, fusoDaCidade: string) =>
  minutosAteFechar(h, agora, fusoDaCidade) !== null

describe("situacaoDoHorario", () => {
  const semana: HorarioSemanal = { 4: [[480, 1080]], 5: [[480, 720]], 1: [[540, 1200]] }
  const ler = (hora: string, h = semana, pausa: Parameters<typeof situacaoDoHorario>[3] = null) =>
    situacaoDoHorario(h, as(hora), fuso, pausa)

  it("diz até que horas, quando falta pouco e quando abre", () => {
    expect(ler("10:00")).toEqual({
      quando: ["aberto", "hoje", "amanha"],
      tom: "ok",
      detalhe: "até 18h",
      amanha: "8h às 12h",
    })
    expect(ler("17:41")).toMatchObject({ tom: "fim", detalhe: "em 20 min" })
    expect(ler("07:00")).toMatchObject({ tom: "fe", detalhe: "abre hoje às 8h" })
    expect(ler("19:00")).toMatchObject({
      tom: "fe",
      detalhe: "abre amanhã às 8h",
      quando: ["amanha"],
    })
    expect(ler("19:00", { 1: [[570, 600]] }).detalhe).toBe("abre segunda às 9h30")
    expect(ler("19:00", { 4: [[0, 1440]] }).detalhe).toBe("24 horas")
    expect(ler("23:00", { 4: [[1080, 120]] }).detalhe).toBe("até 2h")
  })
  it("Ainda hoje e Hoje à noite só valem nas horas em que ajudam", () => {
    const noite: HorarioSemanal = { 4: [[1080, 1320]] }
    expect(ler("11:00", noite).quando).toEqual(["hoje"])
    expect(ler("13:00", noite).quando).toEqual(["hoje", "noite"])
    expect(ler("17:30", noite).quando).toEqual(["noite"])
    expect(ler("18:30", noite).quando).toEqual(["aberto"])
    expect(ler("16:45", { 4: [[480, 1020]] }).quando).toEqual(["aberto"])
  })
  it("a pausa tira de agora e de hoje; férias tiram também de amanhã", () => {
    expect(ler("10:00", semana, { hoje: true, voltaEm: null }).quando).toEqual(["amanha"])
    expect(ler("10:00", semana, { hoje: false, voltaEm: "2027-01-01" }).quando).toEqual(["amanha"])
    expect(ler("10:00", semana, { hoje: false, voltaEm: "2027-01-02" }).quando).toEqual([])
  })
})

describe("aberto neste instante", () => {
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

describe("horarioJaServe", () => {
  it("pede ao menos um em cada quatro", () => {
    expect(horarioJaServe(0, 0)).toBe(false)
    expect(horarioJaServe(0, 10)).toBe(false)
    expect(horarioJaServe(2, 9)).toBe(false)
    expect(horarioJaServe(2, 8)).toBe(true)
  })
})
