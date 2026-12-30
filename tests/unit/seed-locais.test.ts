import { afterEach, describe, expect, it, vi } from "vitest"
// @ts-expect-error script sem tipos
import { importServices, prepareServices } from "../../scripts/seed-locais.mjs"

const base = { fonte: "fixture", data: "2026-12-22", telefone: "92 3000-0000" }

afterEach(() => vi.unstubAllGlobals())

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
    expect(rows.map((row: { address: string | null }) => row.address)).toEqual([
      "Rua Inventada, 1",
      "Rua Inventada, 9",
    ])
    expect(rows[0].search_text).not.toContain("inventada")
    expect(rows[1].search_text).toContain("creche")
    expect(rows[1].has_childcare).toBe(true)
  })
  it("não leva telefone nem endereço de pessoa física, só o bairro", () => {
    const { rows, summary } = prepareServices({
      saude: [
        {
          ...base,
          id: "cnes-3",
          nome: "Pessoa Fictícia",
          tipo: "Consultório",
          bairro: "Bairro Fictício",
          endereco: "Rua Inventada, 2",
          pessoaFisica: true,
        },
      ],
      escolas: [],
    })
    expect(rows[0]).toMatchObject({
      phone: null,
      address: null,
      neighborhood: "Bairro Fictício",
    })
    expect(JSON.stringify(rows)).not.toMatch(/inventada/i)
    expect(summary).toMatchObject({ com_endereco: 0, saude_so_com_bairro: 1 })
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
  it("no particular, nome que não é claramente de estabelecimento fica só com o bairro", () => {
    const casos = [
      { nome: "Fulana de Tal", tipo: "Consultório", mostra: false },
      { nome: "Fulano Odontologia", tipo: "Clínica", mostra: false },
      { nome: "Clínica Dr Fulano", tipo: "Clínica", mostra: false },
      { nome: "Instituto Fictício", tipo: "Consultório", mostra: true },
      { nome: "Nome Qualquer", tipo: "Hospital", mostra: true },
      { nome: "Usf Dra Fictícia", tipo: "Unidade básica de saúde", rede: "pública", mostra: true },
    ]
    const { rows } = prepareServices({
      saude: casos.map(({ mostra, ...caso }, n) => ({
        ...base,
        ...caso,
        id: `cnes-${n + 30}`,
        endereco: "Rua Inventada, 4",
      })),
      escolas: [],
    })
    expect(rows.map((row: { address: string | null }) => row.address !== null)).toEqual(
      casos.map((caso) => caso.mostra),
    )
  })
  it("estabelecimento revisado pelo código mostra, menos se marcado como pessoa física", () => {
    const item = { ...base, id: "cnes-973", nome: "Nome Sintético", tipo: "Clínica" }
    const endereco = "Rua Inventada, 5"
    const linha = (extra: object) =>
      prepareServices({ saude: [{ ...item, endereco, ...extra }], escolas: [] }).rows[0].address
    expect(linha({})).toBe(endereco)
    expect(linha({ pessoaFisica: true })).toBeNull()
  })
  it("tira do endereço da escola o CEP, o s/n e o bairro repetido, sem cortar a rua", () => {
    const casos = [
      [
        "RUA INVENTADA, 13 CASA DOIS. BAIRRO FICTICIO. 69000-000 Manaus - AM.",
        "Rua Inventada, 13 Casa Dois",
      ],
      [
        "DA INVENTADA, 7 BAIRRO FICTICIO. BAIRRO FICTICIO. 69000-000 Manaus - AM.",
        "Da Inventada, 7",
      ],
      ["RUA BAIRRO FICTICIO, S/N BAIRRO FICTICIO. 69000-000 Manaus - AM.", "Rua Bairro Ficticio"],
      ["RUA 17, S/N JARDIM. BAIRRO FICTICIO. 69000-000 Manaus - AM.", "Rua 17, Jardim"],
      ["BAIRRO FICTICIO. 69000-000 Manaus - AM.", "Bairro Ficticio"],
      ["", null],
    ]
    const { rows } = prepareServices({
      saude: [
        {
          ...base,
          id: "cnes-8",
          nome: "Posto",
          tipo: "Posto",
          bairro: "Bairro Fictício",
          bairroOficial: true,
        },
      ],
      escolas: casos.map(([endereco], n) => ({
        ...base,
        id: `inep-${n + 10}`,
        nome: "Escola Fictícia",
        rede: "municipal",
        endereco,
      })),
    })
    expect(rows.slice(1).map((row: { address: string | null }) => row.address)).toEqual(
      casos.map(([, esperado]) => esperado),
    )
  })
  it("a recarga atualiza a linha que já existe e sempre manda o endereço, mesmo nulo", async () => {
    const pedir = vi.fn(async (_url: string, _opcoes: RequestInit) => new Response(null))
    vi.stubGlobal("fetch", pedir)
    const item = {
      ...base,
      nome: "Clínica Fictícia",
      tipo: "Clínica",
      endereco: "Rua Inventada, 3",
    }
    const { rows } = prepareServices({
      saude: [
        { ...item, id: "cnes-20" },
        { ...item, id: "cnes-21", pessoaFisica: true },
      ],
      escolas: [],
    })
    await importServices({ url: "http://banco.teste", key: "k", locality: "l" }, rows)
    const [url, opcoes] = pedir.mock.calls[0] ?? []
    expect(url).toContain("on_conflict=locality_id,source_key")
    expect(opcoes?.headers).toMatchObject({
      Prefer: "resolution=merge-duplicates,return=minimal",
    })
    expect(
      JSON.parse(String(opcoes?.body)).map((row: { address: string | null }) => row.address),
    ).toEqual(["Rua Inventada, 3", null])
  })
  it("recusa origem repetida ou sem identificador", () => {
    const item = { ...base, id: "cnes-4", nome: "Posto", tipo: "Posto" }
    expect(() => prepareServices({ saude: [item, item], escolas: [] })).toThrow("repetido")
    expect(() => prepareServices({ saude: [{ ...item, id: "x" }], escolas: [] })).toThrow()
  })
})
