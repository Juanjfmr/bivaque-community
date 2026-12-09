import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { CAPAS_DE_AREA, capaDaCidade, capaDoAnuncio, capaDoNegocio } from "../src/editorial/acervo"

const PUBLIC = join(import.meta.dirname, "..", "public")
const GERADO = join(import.meta.dirname, "..", "..", "..", "supabase", "database.generated.ts")
const categoriasDoBanco = () => {
  const fonte = readFileSync(GERADO, "utf8")
  const bloco = /provider_category: \[([\s\S]*?)\]/.exec(fonte)?.[1] ?? ""
  return [...bloco.matchAll(/"([a-z0-9_]+)"/g)].map((resultado) => resultado[1] ?? "")
}
const assetExists = (src: string) => existsSync(join(PUBLIC, src.replace(/^\//, "")))

const CATEGORIAS_DE_NEGOCIO = [
  "alimentacao",
  "casa_e_reformas",
  "assistencia_tecnica",
  "mudanca_e_transporte",
  "imoveis",
  "documentacao_e_financas",
  "saude_e_bem_estar",
  "beleza",
  "educacao_e_aulas",
  "automotivo",
  "eventos_e_festas",
  "pets",
] as const

const CATEGORIAS_DE_DESAPEGO = [
  "casa_moveis",
  "eletronicos",
  "esporte",
  "infantil",
  "veiculos",
  "outros",
] as const

describe("acervo editorial", () => {
  it("tem uma capa WebP existente para cada categoria do enum de negócios", () => {
    expect(CATEGORIAS_DE_NEGOCIO).toHaveLength(12)
    expect([...CATEGORIAS_DE_NEGOCIO].sort()).toEqual(categoriasDoBanco().sort())
    for (const id of CATEGORIAS_DE_NEGOCIO) {
      const capa = capaDoNegocio(id)
      expect(capa.src).toBe(`/editorial/negocios/${id}.webp`)
      expect(assetExists(capa.src), id).toBe(true)
    }
  })

  it("tem capa WebP existente para cada uma das seis categorias de Desapegos", () => {
    expect(CATEGORIAS_DE_DESAPEGO).toHaveLength(6)
    for (const id of CATEGORIAS_DE_DESAPEGO) {
      const capa = capaDoAnuncio("item", id)
      expect(capa.src).toBe(`/editorial/desapegos/${id}.webp`)
      expect(assetExists(capa.src), id).toBe(true)
    }
  })

  it("mantém as três capas de área com respectivos arquivos no public", () => {
    expect(Object.keys(CAPAS_DE_AREA).sort()).toEqual(["encontros", "grupos", "indicacoes"])
    for (const [id, capa] of Object.entries(CAPAS_DE_AREA)) {
      expect(capa.src).toBe(`/editorial/areas/${id}.webp`)
      expect(assetExists(capa.src), id).toBe(true)
    }
  })

  it("mantém em disco as quatro cenas solicitadas para a entrada", () => {
    for (const id of ["conta", "vinculo", "cidade", "encontro"]) {
      const src = `/ilustracoes/${id}.webp`
      expect(assetExists(src), id).toBe(true)
    }
  })

  it("usa a capa nacional para Curitiba tanto no Início quanto no Guia", () => {
    for (const papel of ["inicio", "guia"] as const) {
      const capa = capaDaCidade("Curitiba", papel)
      expect(capa.src).toBe("/editorial/cidades/nacional.webp")
      expect(assetExists(capa.src)).toBe(true)
    }
  })

  it("usa as capas de reserva para categorias ausentes ou desconhecidas", () => {
    for (const categoria of [null, "não cadastrada", "constructor"]) {
      expect(capaDoNegocio(categoria).src).toBe("/editorial/cidades/nacional.webp")
      expect(capaDoAnuncio("item", categoria).src).toBe("/editorial/desapegos/outros.webp")
      expect(capaDoAnuncio("property", categoria).src).toBe("/editorial/negocios/imoveis.webp")
    }
  })

  it("usa a arte própria de Manaus no Início e no Guia", () => {
    const inicio = capaDaCidade("Manaus", "inicio")
    const guia = capaDaCidade("Manaus", "guia")
    expect(inicio.src).toBe("/editorial/cidades/manaus-inicio.webp")
    expect(guia.src).toBe("/editorial/cidades/manaus-guia.webp")
    expect(assetExists(inicio.src)).toBe(true)
    expect(assetExists(guia.src)).toBe(true)
  })
})
