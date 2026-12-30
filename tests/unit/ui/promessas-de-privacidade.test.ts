import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { CONTEUDO } from "../../../apps/web/app/pagina-inicial-conteudo"

const COMPORTAMENTO = readFileSync(
  join(import.meta.dirname, "../../../apps/web/public/pagina-inicial/comportamento.js"),
  "utf8",
)
const PROMESSA_FALSA = /nome não aparece|anônim/i

describe("o que o site promete sobre o nome (F04 R12)", () => {
  it("Perguntar e Responder dizem que o nome aparece", () => {
    expect(CONTEUDO).toContain("Seu nome aparece com a pergunta.")
    expect(CONTEUDO).toContain("Seu nome aparece na resposta.")
    expect(CONTEUDO).not.toMatch(PROMESSA_FALSA)
  })

  it("o exemplo mostra o nome às outras famílias e só esconde CPF, e-mail e documento", () => {
    expect(CONTEUDO).toContain("<b>Juliana Martins</b>")
    expect(CONTEUDO).not.toMatch(/Uma família n[oa] /)
    const escondidos = [...CONTEUDO.matchAll(/<dt>([^<]+)<\/dt><dd( data-esconde)?>/g)].flatMap(
      ([, rotulo, esconde]) => (esconde === undefined ? [] : [rotulo]),
    )
    expect(escondidos).toEqual(["CPF", "E-mail", "Documento"])
    // O bairro não sai na pergunta: o exemplo não o mostra.
    expect(CONTEUDO).toContain("<span>Há 2 horas</span>")
  })

  it("o resumo diz o que aparece, o que a pessoa liga e o que nunca aparece (F10 R10)", () => {
    expect(COMPORTAMENTO).toContain("Elas veem a pergunta com o seu nome.")
    expect(COMPORTAMENTO).toContain("só aparecem no seu perfil, e só se você ligar.")
    expect(COMPORTAMENTO).toContain("CPF, e-mail e documento nunca aparecem.")
    expect(COMPORTAMENTO).not.toMatch(/Nome, CPF|unidade militar, e-mail|e o bairro/)
  })
})
