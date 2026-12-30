import { describe, expect, it } from "vitest"
import { CONTEUDO } from "../../../apps/web/app/pagina-inicial-conteudo"

const PROMESSA_FALSA = /nome não aparece|anônim/i

describe("o que o site promete sobre o nome (F04 R12)", () => {
  it("Perguntar e Responder dizem que o nome aparece", () => {
    expect(CONTEUDO).toContain("Seu nome aparece com a pergunta.")
    expect(CONTEUDO).toContain("Seu nome aparece na resposta.")
    expect(CONTEUDO).not.toMatch(PROMESSA_FALSA)
  })
})
