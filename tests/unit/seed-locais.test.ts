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
          atendeSus: true,
          especialidades: ["Medico pediatra", "Medico anestesiologista"],
          bairro: "Bairro Fictício",
          bairroOficial: true,
          endereco: "Rua Inventada, 1",
        },
      ],
      escolas: [
        {
          ...base,
          id: "inep-2",
          nome: "Escola Fictícia",
          tipo: "Escola",
          rede: "privada",
          creche: true,
          etapas: ["Ensino Fundamental"],
          endereco: "RUA INVENTADA, 9 BAIRRO FICTICIO. 69000-000 Manaus - AM.",
        },
      ],
    })
    expect(rows[0].search_text).toContain("medico pediatra")
    expect(rows[0]).toMatchObject({
      specialties: ["Pediatra"],
      takes_sus: true,
      is_public: true,
    })
    expect(rows[0].offer_text).toContain("pediatria")
    expect(rows[0].search_text).toContain("medico anestesiologista")
    expect(rows[1]).toMatchObject({
      service_type: "Escola particular",
      specialties: ["Creche", "Ensino Fundamental"],
      takes_sus: false,
      is_public: false,
    })
    expect(rows[1].neighborhood).toBe("Bairro Fictício")
    expect(JSON.stringify(rows)).not.toMatch(/inventada/i)
    expect(rows[1].search_text).toContain("creche")
    expect(rows[1].has_childcare).toBe(true)
  })
  it("não leva telefone de pessoa física", () => {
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
    expect(rows[0]).toMatchObject({ phone: null })
  })
  it("não leva celular de consultório nem número dividido com pessoa física", () => {
    const item = { ...base, nome: "Lugar Fictício" }
    const { rows } = prepareServices({
      saude: [
        { ...item, id: "cnes-5", tipo: "Consultório", telefone: "92 98400-0000" },
        { ...item, id: "cnes-6", tipo: "Consultório", pessoaFisica: true },
        { ...item, id: "cnes-7", tipo: "Clínica" },
      ],
      escolas: [],
    })
    expect(rows.map((row: { phone: string | null }) => row.phone)).toEqual([null, null, null])
  })
  it("recusa origem repetida ou sem identificador", () => {
    const item = { ...base, id: "cnes-4", nome: "Posto", tipo: "Posto" }
    expect(() => prepareServices({ saude: [item, item], escolas: [] })).toThrow("repetido")
    expect(() => prepareServices({ saude: [{ ...item, id: "x" }], escolas: [] })).toThrow()
  })
})
