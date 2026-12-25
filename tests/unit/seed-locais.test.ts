import { describe, expect, it } from "vitest"
// @ts-expect-error script sem tipos
import { prepareServices } from "../../scripts/seed-locais.mjs"

const base = { fonte: "fixture", data: "2026-12-22", telefone: "92 3000-0000" }

describe("carga de saúde e escolas", () => {
  it("põe a especialidade na busca e marca creche", () => {
    const { rows } = prepareServices({
      saude: [
        {
          ...base,
          id: "cnes-1",
          nome: "Clínica Fictícia",
          tipo: "Clínica",
          especialidades: ["Médico pediatra"],
          endereco: "Rua Inventada, 1",
        },
      ],
      escolas: [{ ...base, id: "inep-2", nome: "Escola Fictícia", tipo: "Escola", creche: true }],
    })
    expect(rows[0].search_text).toContain("medico pediatra")
    expect(rows[0].address).toBe("Rua Inventada, 1")
    expect(rows[1].search_text).toContain("creche")
    expect(rows[1].has_childcare).toBe(true)
  })
  it("não leva endereço nem telefone de pessoa física", () => {
    const { rows } = prepareServices({
      saude: [
        {
          ...base,
          id: "cnes-3",
          nome: "Pessoa Fictícia",
          tipo: "Consultório",
          endereco: "Rua Inventada, 2",
          pessoaFisica: true,
        },
      ],
      escolas: [],
    })
    expect(rows[0]).toMatchObject({ address: null, phone: null })
    expect(rows[0].search_text).not.toContain("inventada")
  })
  it("recusa origem repetida ou sem identificador", () => {
    const item = { ...base, id: "cnes-4", nome: "Posto", tipo: "Posto" }
    expect(() => prepareServices({ saude: [item, item], escolas: [] })).toThrow("repetido")
    expect(() => prepareServices({ saude: [{ ...item, id: "x" }], escolas: [] })).toThrow()
  })
})
