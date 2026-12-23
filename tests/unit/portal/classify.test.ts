import { describe, expect, it } from "vitest"
import { classifyPortalResponse } from "web/lib/portal/classify"
import type { PortalApiResponse, VerificationResult } from "web/lib/portal/types"

const activeFederalRecord: PortalApiResponse = [
  {
    orgao_servidor: "Comando do Exército",
    situacao_funcional: "ATIVO PERMANENTE",
  },
]

const veteranReformadoRecord: PortalApiResponse = [
  {
    orgao_servidor: "Comando da Aeronáutica",
    situacao_funcional: "reformado",
  },
]

const militaryPensionerRecord: PortalApiResponse = [
  {
    orgao_servidor: "Comando da Marinha",
    situacao_funcional: "PENSIONISTA MILITAR",
  },
]

const civilianRecord: PortalApiResponse = [
  {
    orgao_servidor: "Ministério da Educação",
    situacao_funcional: "ATIVO PERMANENTE",
  },
]

const nonFederalMilitaryRecord: PortalApiResponse = [
  {
    orgao_servidor: "Polícia Militar do Estado de São Paulo",
    situacao_funcional: "ATIVO",
  },
]

const nonMilitaryPensionerRecord: PortalApiResponse = [
  {
    orgao_servidor: "Ministério da Previdência",
    situacao_funcional: "PENSIONISTA",
  },
]

const ambiguousRecord: PortalApiResponse = [
  {
    orgao_servidor: "Comando do Exército",
    situacao_funcional: "CEDIDO",
  },
]

const multipleMatchResponse: PortalApiResponse = [
  {
    orgao_servidor: "Comando do Exército",
    situacao_funcional: "ATIVO PERMANENTE",
  },
  {
    orgao_servidor: "Comando da Marinha",
    situacao_funcional: "ATIVO PERMANENTE",
  },
]

const emptyResponse: PortalApiResponse = []

describe("classifyPortalResponse", () => {
  describe("positive classifications", () => {
    it("classifies federal active military as verified", () => {
      // Given a single federal active military Portal record
      // When the classifier processes the response
      const result = classifyPortalResponse(activeFederalRecord)

      // Then the holder is verified as active_federal_military
      expect(result).toEqual<VerificationResult>({
        status: "verified",
        eligibilityClass: "active_federal_military",
      })
    })

    it("classifies reformado (federal) as veteran", () => {
      // Given a single federal reformado Portal record
      // When the classifier processes the response
      const result = classifyPortalResponse(veteranReformadoRecord)

      // Then the reformado source label maps to internal veteran
      expect(result).toEqual<VerificationResult>({
        status: "verified",
        eligibilityClass: "veteran",
      })
    })

    it("classifies federal military pensioner as verified", () => {
      // Given a single federal military pensioner Portal record
      // When the classifier processes the response
      const result = classifyPortalResponse(militaryPensionerRecord)

      // Then the holder is verified as military_pensioner
      expect(result).toEqual<VerificationResult>({
        status: "verified",
        eligibilityClass: "military_pensioner",
      })
    })
  })

  describe("rejections", () => {
    it("rejects a civilian public servant", () => {
      // Given a civilian record
      // When the classifier processes it
      const result = classifyPortalResponse(civilianRecord)

      // Then it is rejected
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it("rejects non-federal military (state police)", () => {
      // Given a state military police record
      // When the classifier processes it
      const result = classifyPortalResponse(nonFederalMilitaryRecord)

      // Then non-federal military is rejected
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it("rejects a non-military pensioner", () => {
      // Given a civilian pensioner record
      // When the classifier processes it
      const result = classifyPortalResponse(nonMilitaryPensionerRecord)

      // Then non-military pensioner is rejected
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it("rejects ambiguous status (cedido)", () => {
      // Given an active-but-ceded record
      // When the classifier processes it
      const result = classifyPortalResponse(ambiguousRecord)

      // Then ambiguous records are rejected
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it("rejects multiple-match responses", () => {
      // Given a response with multiple records
      // When the classifier processes it
      const result = classifyPortalResponse(multipleMatchResponse)

      // Then multiple records are rejected
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it("rejects an empty response", () => {
      // Given a response with no records
      // When the classifier processes it
      const result = classifyPortalResponse(emptyResponse)

      // Then empty results are rejected
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })
  })

  describe("alternative field names", () => {
    it("uses orgao as fallback for orgao_servidor", () => {
      // Given a record that uses the orgao field instead of orgao_servidor
      const result = classifyPortalResponse([
        {
          orgao: "Comando do Exército",
          situacao_funcional: "ATIVO PERMANENTE",
        },
      ])

      // Then the classifier still resolves correctly
      expect(result).toEqual<VerificationResult>({
        status: "verified",
        eligibilityClass: "active_federal_military",
      })
    })

    it("uses situacao as fallback for situacao_funcional", () => {
      // Given a record that uses the situacao field
      const result = classifyPortalResponse([
        {
          orgao_servidor: "Comando da Aeronáutica",
          situacao: "reformado",
        },
      ])

      // Then the classifier still maps reformado to veteran
      expect(result).toEqual<VerificationResult>({
        status: "verified",
        eligibilityClass: "veteran",
      })
    })

    it("uses orgao_lotacao as another fallback", () => {
      // Given a record that uses orgao_lotacao
      const result = classifyPortalResponse([
        {
          orgao_lotacao: "Ministério da Defesa",
          situacao_funcional: "ATIVO",
        },
      ])

      // Then the classifier resolves via the fallback
      expect(result.status).toBe("verified")
      expect(result.status === "verified" && result.eligibilityClass).toBe(
        "active_federal_military",
      )
    })
  })

  describe("explicitly non-eligible military", () => {
    it("rejects reformado from non-federal military", () => {
      // Given a state-level reformado record
      const result = classifyPortalResponse([
        {
          orgao_servidor: "Polícia Militar do Estado do Rio de Janeiro",
          situacao_funcional: "reformado",
        },
      ])

      // Then non-federal reformado is rejected
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it("rejects pensioner from non-federal military", () => {
      // Given a state-level military pensioner
      const result = classifyPortalResponse([
        {
          orgao_servidor: "Bombeiro Militar do Distrito Federal",
          situacao_funcional: "PENSIONISTA MILITAR",
        },
      ])

      // Then non-federal military pensioner is rejected
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })
  })

  describe("additional ambiguous statuses", () => {
    it("rejects DISPONIBILIDADE status", () => {
      const result = classifyPortalResponse([
        { orgao_servidor: "Comando da Marinha", situacao_funcional: "DISPONIBILIDADE" },
      ])
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it("rejects LICENÇA status", () => {
      const result = classifyPortalResponse([
        { orgao_servidor: "Comando da Aeronáutica", situacao_funcional: "LICENÇA" },
      ])
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it("rejects EXONERADO status", () => {
      const result = classifyPortalResponse([
        { orgao_servidor: "Ministério da Defesa", situacao_funcional: "EXONERADO" },
      ])
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it("rejects DEMITIDO status", () => {
      const result = classifyPortalResponse([
        { orgao_servidor: "Comando do Exército", situacao_funcional: "DEMITIDO" },
      ])
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })
  })

  describe("edge case records", () => {
    it("rejects a null record element", () => {
      const result = classifyPortalResponse([null] as unknown as PortalApiResponse)
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it("rejects an empty object record", () => {
      const result = classifyPortalResponse([{}] as PortalApiResponse)
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it("rejects a record with only org field but non-military", () => {
      const result = classifyPortalResponse([{ orgao_servidor: "Ministério da Educação" }])
      expect(result.status).toBe("rejected")
    })

    it("rejects a record with only situacao but no org", () => {
      const result = classifyPortalResponse([{ situacao_funcional: "ATIVO PERMANENTE" }])
      expect(result.status).toBe("rejected")
    })

    it("rejects a record with non-string org field", () => {
      const result = classifyPortalResponse([
        { orgao_servidor: 42, situacao_funcional: "ATIVO PERMANENTE" },
      ] as unknown as PortalApiResponse)
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })
  })

  describe("mixed civil and military multiple match", () => {
    it("rejects when one record is federal military and another is civil", () => {
      const result = classifyPortalResponse([
        { orgao_servidor: "Comando do Exército", situacao_funcional: "ATIVO PERMANENTE" },
        { orgao_servidor: "Ministério da Educação", situacao_funcional: "ATIVO PERMANENTE" },
      ])
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })
  })

  // P0 Task 5 / Task 7 follow-up: the suggested name comes from the Portal
  // payload. The path is `servidor.pessoa.nome`. The classifier must
  // - preserve the original casing (the field is shown to the member
  //   in the post-eligibility step, and the member wrote it the way
  //   they wrote it), and
  // - tolerate the field being absent (the verification continues and
  //   the post-eligibility step simply starts with an empty name).
  describe("suggestedName from servidor.pessoa.nome", () => {
    it("preserves the original casing when the field is present", () => {
      // Given a verified record with a mixed-case name at the deep path
      const result = classifyPortalResponse([
        {
          orgao_servidor: "Comando do Exército",
          situacao_funcional: "ATIVO PERMANENTE",
          servidor: { pessoa: { nome: "João da Silva" } },
        },
      ])

      // When the verdict is verified
      // Then the suggested name carries the original casing, not uppercased
      expect(result).toEqual<VerificationResult>({
        status: "verified",
        eligibilityClass: "active_federal_military",
        suggestedName: "João da Silva",
      })
    })

    it("verifies without suggestedName when the field is absent", () => {
      // Given a verified record with no name at the deep path
      const result = classifyPortalResponse([
        {
          orgao_servidor: "Comando do Exército",
          situacao_funcional: "ATIVO PERMANENTE",
        },
      ])

      // When the verdict is verified
      // Then there is no suggestedName - the post-eligibility step starts
      // with an empty name, and the absence does not break the verification.
      expect(result).toEqual<VerificationResult>({
        status: "verified",
        eligibilityClass: "active_federal_military",
      })
      expect(result).not.toHaveProperty("suggestedName")
    })
  })

  describe("veteran statuses from CGU bases", () => {
    const federalCommands = ["Comando da Aeronáutica", "Comando do Exército", "Comando da Marinha"]
    const veteranStatuses = ["MILITAR DA RESERVA", "MILITAR REFORMADO"]

    it.each(
      federalCommands.flatMap((orgao) => veteranStatuses.map((situacao) => ({ orgao, situacao }))),
    )("classifies $situacao at $orgao as veteran without ficha", ({ orgao, situacao }) => {
      // Given a federal command record without any ficha
      // When the classifier processes the response
      const result = classifyPortalResponse([
        { orgao_servidor: orgao, situacao_funcional: situacao },
      ])

      // Then the status maps to veteran
      expect(result).toEqual<VerificationResult>({
        status: "verified",
        eligibilityClass: "veteran",
      })
    })

    it.each(
      federalCommands.flatMap((orgao) =>
        veteranStatuses.map((situacao) => ({
          orgao,
          situacao: situacao.charAt(0) + situacao.slice(1).toLowerCase(),
        })),
      ),
    )("classifies mixed-case $situacao at $orgao as veteran", ({ orgao, situacao }) => {
      // Given a federal command record with mixed-case status
      // When the classifier processes the response
      const result = classifyPortalResponse([
        { orgao_servidor: orgao, situacao_funcional: situacao },
      ])

      // Then normalization still maps it to veteran
      expect(result).toEqual<VerificationResult>({
        status: "verified",
        eligibilityClass: "veteran",
      })
    })
  })

  describe("veteran statuses rejected outside federal scope", () => {
    const veteranStatuses = ["MILITAR DA RESERVA", "MILITAR REFORMADO"]
    const nonFederalOrgs = ["Polícia Militar do Estado de São Paulo", "Ministério da Educação", ""]

    it.each(
      veteranStatuses.flatMap((situacao) => nonFederalOrgs.map((orgao) => ({ situacao, orgao }))),
    )("rejects $situacao at '$orgao'", ({ situacao, orgao }) => {
      // Given a veteran status from a non-federal or missing órgão
      // When the classifier processes the response
      const result = classifyPortalResponse([
        { orgao_servidor: orgao, situacao_funcional: situacao },
      ])

      // Then it is rejected
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })

    it.each(veteranStatuses)(
      "rejects %s when tipoServidor is civil in the nested shape",
      (situacao) => {
        // Given a nested civil record at a federal command without ficha
        const result = classifyPortalResponse([
          {
            servidor: {
              situacao,
              tipoServidor: "Servidor",
              orgaoServidorLotacao: { nome: "Comando do Exército" },
            },
          },
        ])

        // Then the civil type refuses it
        expect(result).toEqual<VerificationResult>({ status: "rejected" })
      },
    )

    it("rejects non-exact status MILITAR DA RESERVA NÃO REMUNERADA", () => {
      // Given a status that only starts with the accepted text
      const result = classifyPortalResponse([
        {
          orgao_servidor: "Comando do Exército",
          situacao_funcional: "MILITAR DA RESERVA NÃO REMUNERADA",
        },
      ])

      // Then Set equality rejects it
      expect(result).toEqual<VerificationResult>({ status: "rejected" })
    })
  })

  describe("priority between veteran sources for the same person", () => {
    const person = { nome: "Pessoa Fictícia", cpfFormatado: "***.000.000-**" }
    const record = (situacao: string) => ({
      servidor: {
        pessoa: person,
        situacao,
        tipoServidor: "Militar",
        orgaoServidorLotacao: { nome: "Comando do Exército" },
      },
    })

    it("prefers active_federal_military over a reserva record", () => {
      // Given the same person with a reserva record and an active record
      const result = classifyPortalResponse([record("MILITAR DA RESERVA"), record("Ativo")])

      // Then the active record wins
      expect(result).toEqual<VerificationResult>({
        status: "verified",
        eligibilityClass: "active_federal_military",
        suggestedName: person.nome,
      })
    })

    it("prefers veteran over a pensioner record", () => {
      // Given the same person with a reserva record and a pensioner record
      const result = classifyPortalResponse([
        record("MILITAR DA RESERVA"),
        record("Pensionista militar"),
      ])

      // Then the reserva record wins
      expect(result).toEqual<VerificationResult>({
        status: "verified",
        eligibilityClass: "veteran",
        suggestedName: person.nome,
      })
    })
  })
})
