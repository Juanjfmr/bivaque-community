import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
  type DadosDaMudanca,
  errosDaMudanca,
  LIMITES_DO_ENDERECO,
  MES_DA_MUDANCA,
  mesDaMudancaPassou,
  mesesDaMudanca,
  rotuloDoMes,
} from "@/src/mercado/mudanca"

/**
 * A Mudança no app (V1-005): o mês é MM/AAAA e nada além, a janela é a do banco (corrente a +24) e
 * o endereço só é exigido na escolha exata. Nenhuma função produz ou aceita um dia.
 */

const AGORA = new Date("2026-12-15T12:00:00Z")

const VALIDOS: DadosDaMudanca = {
  titulo: "Mudança: geladeira, sofá e mesa",
  descricao: "Tudo em bom estado, retirada combinada.",
  preco: "450",
  mes: "03/2027",
  cep: "69000-000",
  bairro: "",
  localizacao: "aproximada",
  endereco: "",
}

describe("mesesDaMudanca", () => {
  it("são 25 meses MM/AAAA, do corrente a 24 à frente, atravessando o ano", () => {
    const meses = mesesDaMudanca(AGORA)
    expect(meses).toHaveLength(25)
    expect(meses[0]?.valor).toBe("12/2026")
    expect(meses[1]?.valor).toBe("01/2027")
    expect(meses[24]?.valor).toBe("12/2028")
    for (const mes of meses) expect(mes.valor).toMatch(MES_DA_MUDANCA)
  })

  it("usa o fuso de Brasília: 01/01 02:00Z ainda é dezembro", () => {
    expect(mesesDaMudanca(new Date("2027-01-01T02:00:00Z"))[0]?.valor).toBe("12/2026")
    expect(mesesDaMudanca(new Date("2027-01-01T04:00:00Z"))[0]?.valor).toBe("01/2027")
  })

  it("o rótulo é mês e ano, sem dia", () => {
    expect(rotuloDoMes("03/2027")).toBe("março de 2027")
    for (const mes of mesesDaMudanca(AGORA))
      expect(mes.rotulo).not.toMatch(/\d{1,2}\s+de\s+\w+\s+de/)
  })

  it("o que não é MM/AAAA não vira rótulo", () => {
    for (const ruim of ["15/03/2027", "2027-03-15", "13/2027", "00/2027", "3/2027", "", "x"]) {
      expect(rotuloDoMes(ruim)).toBe("")
    }
  })
})

describe("mesDaMudancaPassou", () => {
  it("o mês corrente e os futuros não passaram; os anteriores sim", () => {
    expect(mesDaMudancaPassou("12/2026", AGORA)).toBe(false)
    expect(mesDaMudancaPassou("01/2027", AGORA)).toBe(false)
    expect(mesDaMudancaPassou("11/2026", AGORA)).toBe(true)
    expect(mesDaMudancaPassou("12/2025", AGORA)).toBe(true)
  })

  it("segue o fuso de Brasília na virada do mês", () => {
    expect(mesDaMudancaPassou("12/2026", new Date("2027-01-01T02:00:00Z"))).toBe(false)
    expect(mesDaMudancaPassou("12/2026", new Date("2027-01-01T04:00:00Z"))).toBe(true)
  })

  it("o que não é MM/AAAA conta como passado: nunca vira mês exibido", () => {
    for (const ruim of ["15/12/2026", "2026-12", "13/2026", "", "x"]) {
      expect(mesDaMudancaPassou(ruim, AGORA)).toBe(true)
    }
  })
})

describe("errosDaMudanca", () => {
  it("dados válidos não têm erro", () => {
    expect(errosDaMudanca(VALIDOS, AGORA)).toEqual({})
  })

  it("recusa mês passado, além de 24 meses, com dia e vazio", () => {
    for (const mes of ["11/2026", "01/2029", "15/03/2027", "2027-03-15", ""]) {
      expect(errosDaMudanca({ ...VALIDOS, mes }, AGORA).mes).toBeDefined()
    }
    expect(errosDaMudanca({ ...VALIDOS, mes: "12/2026" }, AGORA).mes).toBeUndefined()
    expect(errosDaMudanca({ ...VALIDOS, mes: "12/2028" }, AGORA).mes).toBeUndefined()
  })

  it("o CEP é obrigatório e precisa ter oito dígitos", () => {
    expect(errosDaMudanca({ ...VALIDOS, cep: "" }, AGORA).cep).toBeDefined()
    expect(errosDaMudanca({ ...VALIDOS, cep: "123" }, AGORA).cep).toBeDefined()
  })

  it("na exata exige o endereço de 3 a 200; na aproximada não exige", () => {
    const exata = { ...VALIDOS, localizacao: "exata" } as const
    expect(errosDaMudanca({ ...exata, endereco: "" }, AGORA).endereco).toBeDefined()
    expect(errosDaMudanca({ ...exata, endereco: "ab" }, AGORA).endereco).toBeDefined()
    expect(
      errosDaMudanca({ ...exata, endereco: "x".repeat(LIMITES_DO_ENDERECO.maximo + 1) }, AGORA)
        .endereco,
    ).toBeDefined()
    expect(errosDaMudanca({ ...exata, endereco: "Rua A, 100" }, AGORA).endereco).toBeUndefined()
    expect(errosDaMudanca({ ...VALIDOS, endereco: "" }, AGORA).endereco).toBeUndefined()
  })

  it("mantém as regras do desapego (título, preço, descrição)", () => {
    const erros = errosDaMudanca({ ...VALIDOS, titulo: "", preco: "abc", descricao: "" }, AGORA)
    expect(Object.keys(erros).length).toBeGreaterThanOrEqual(2)
  })
})

describe("copy do relato: não promete o que o sistema não garante", () => {
  const fonte = readFileSync(join(process.cwd(), "src/negocios/RelatarNegocio.tsx"), "utf8")

  it("depois de enviar diz só que a equipe vai analisar", () => {
    expect(fonte).toContain("Relato enviado. A equipe do Bivaque vai analisar.")
  })

  it("não fala de prazo, de ocultação, de contagem de pessoas nem de punição", () => {
    const texto = fonte.replace(/\/\*[\s\S]*?\*\//g, "")
    expect(texto).not.toMatch(/24\s*h|horas|prazo|retirad|ocult|banid|suspens|outras pessoas/i)
  })
})
