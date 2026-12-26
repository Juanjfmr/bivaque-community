import { describe, expect, it } from "vitest"
import {
  filtroNaLista,
  filtroPrazoTerminou,
  hojeDoPrazo,
  naListaAte,
  prazoRenovado,
  prazoTerminou,
} from "web/lib/listings/prazo"

const AGORA = new Date("2026-12-20T15:00:00.000Z")
const linha = (mudancas: Partial<Parameters<typeof naListaAte>[0]> = {}) => ({
  kind: "item",
  created_at: "2026-12-01T12:00:00.000Z",
  available_until: null,
  moving_month: null,
  ...mudancas,
})

describe("prazo do desapego na lista", () => {
  it("o dia vira à meia-noite de Manaus, não à de Londres", () => {
    expect(hojeDoPrazo(new Date("2026-12-21T03:59:00.000Z"))).toBe("2026-12-20")
    expect(hojeDoPrazo(new Date("2026-12-21T04:00:00.000Z"))).toBe("2026-12-21")
  })

  it("vale a data informada; sem data, 30 dias da criação", () => {
    expect(naListaAte(linha({ available_until: "2026-12-25" }))).toBe("2026-12-25")
    expect(naListaAte(linha())).toBe("2026-12-31")
  })

  it("imóvel e Mudança sem data não têm prazo aqui", () => {
    expect(naListaAte(linha({ kind: "property" }))).toBeNull()
    expect(naListaAte(linha({ moving_month: "2027-01-01" }))).toBeNull()
    expect(prazoTerminou(linha({ kind: "property" }), AGORA)).toBe(false)
  })

  it("o último dia ainda está na lista; termina no dia seguinte", () => {
    expect(prazoTerminou(linha({ available_until: "2026-12-20" }), AGORA)).toBe(false)
    expect(prazoTerminou(linha({ available_until: "2026-12-19" }), AGORA)).toBe(true)
  })

  it("renova por 15 dias só quem venceu ou está a menos de 3 dias do fim", () => {
    expect(prazoRenovado(linha({ available_until: "2026-12-01" }), AGORA)).toBe("2027-01-04")
    expect(prazoRenovado(linha({ available_until: "2026-12-22" }), AGORA)).toBe("2027-01-04")
    expect(prazoRenovado(linha({ available_until: "2026-12-23" }), AGORA)).toBeNull()
    expect(prazoRenovado(linha({ kind: "property" }), AGORA)).toBeNull()
  })

  it("os dois filtros do banco se completam no mesmo corte", () => {
    expect(filtroNaLista(AGORA)).toBe(
      "kind.eq.property,available_until.gte.2026-12-20," +
        "and(available_until.is.null,moving_month.not.is.null)," +
        'and(available_until.is.null,created_at.gte."2026-11-20T04:00:00.000Z")',
    )
    expect(filtroPrazoTerminou(AGORA)).toBe(
      "available_until.lt.2026-12-20," +
        'and(available_until.is.null,moving_month.is.null,created_at.lt."2026-11-20T04:00:00.000Z")',
    )
  })
})
