import { describe, expect, it } from "vitest"
import { classifyPortalResponse } from "web/lib/portal/classify"
import type { PortalApiResponse } from "web/lib/portal/types"

const person = { nome: "Pessoa Sintética", cpfFormatado: "***.000.000-**" }
function record(situacao: string, tipoServidor = "Militar", orgao = "Comando da Aeronáutica") {
  return {
    servidor: { pessoa: person, situacao, tipoServidor, orgaoServidorLotacao: { nome: orgao } },
  }
}

describe("múltiplos vínculos e reserva", () => {
  const active = record("Ativo")
  const veteran = record("Inativo")
  const pension = record("Pensionista")
  const civilian = record("Ativo", "Civil")
  const police = record("Inativo", "Militar", "Polícia Militar")
  const ambiguous = record("Cedido")
  const verified = {
    status: "verified",
    eligibilityClass: "active_federal_military",
    suggestedName: person.nome,
  }

  it("avalia cada vínculo isoladamente nas duas ordens e ignora entradas inválidas", () => {
    for (const records of [
      [civilian, police, ambiguous, active, null, {}],
      [active, ambiguous, police, civilian, null, {}],
    ]) {
      expect(classifyPortalResponse(records as unknown as PortalApiResponse)).toEqual(verified)
    }
  })

  it("prioriza ativa, reserva e pensionista independentemente da ordem", () => {
    for (const records of [
      [pension, veteran, active],
      [active, veteran, pension],
    ]) {
      expect(classifyPortalResponse(records)).toEqual(verified)
    }
    expect(classifyPortalResponse([pension, veteran])).toEqual({
      status: "verified",
      eligibilityClass: "veteran",
      suggestedName: person.nome,
    })
    const named = {
      servidor: { ...active.servidor, pessoa: { ...person, nome: "  PESSOA SINTÉTICA  " } },
    }
    expect(classifyPortalResponse([veteran, named])).toEqual({
      ...verified,
      suggestedName: "PESSOA SINTÉTICA",
    })
  })

  it("recusa quando nenhum vínculo é elegível e não combina campos", () => {
    expect(classifyPortalResponse([civilian, police, ambiguous])).toEqual({ status: "rejected" })
    expect(classifyPortalResponse([record("Ativo", "Civil"), record("Cedido")])).toEqual({
      status: "rejected",
    })
  })

  it("recusa identidades diferentes ou incompletas", () => {
    for (const pessoa of [
      { ...person, nome: "Outra Pessoa" },
      { ...person, cpfFormatado: "***.111.111-**" },
      { nome: person.nome },
      { cpfFormatado: person.cpfFormatado },
    ]) {
      expect(
        classifyPortalResponse([active, { servidor: { ...civilian.servidor, pessoa } }]),
      ).toEqual({ status: "rejected" })
    }
  })

  it("aceita inativo federal com prova militar e recusa civil ou PM", () => {
    expect(classifyPortalResponse([veteran])).toEqual({
      status: "verified",
      eligibilityClass: "veteran",
      suggestedName: person.nome,
    })
    expect(
      classifyPortalResponse([{ ...record("Inativo", "Civil"), fichasMilitar: [{}] }]),
    ).toEqual({ status: "verified", eligibilityClass: "veteran", suggestedName: person.nome })
    expect(classifyPortalResponse([record("Inativo", "Civil")])).toEqual({ status: "rejected" })
    expect(classifyPortalResponse([record("Inativo", "")])).toEqual({ status: "rejected" })
    expect(classifyPortalResponse([police])).toEqual({ status: "rejected" })
    expect(classifyPortalResponse([civilian])).toEqual({ status: "rejected" })
    expect(classifyPortalResponse([record("Ativo", "")])).toEqual(verified)
  })
})
