import { expect, it } from "vitest"
import { corresponde, descricao, segmento } from "../src/negocios/busca"

const ficha = {
  id: "teste",
  nome: "Oficina Exemplo",
  categoria: "assistencia_tecnica",
  categoriaNome: "Assistência técnica",
  reivindicado: false,
  indicacoes: 0,
  descricao: "Segmento: Ar-condicionado.",
}
it("filtra por segmento e não inventa reparos", () => {
  expect(segmento(ficha)).toBe("Ar-condicionado")
  expect(corresponde(ficha, "split")).toBe(true)
  expect(corresponde(ficha, "consertar geladeira")).toBe(false)
  expect(corresponde(ficha, "instalar split")).toBe(false)
  expect(
    corresponde({ ...ficha, descricao: "Instalação de ar-condicionado" }, "instalar split"),
  ).toBe(true)
})
it("ignora acentos e separa gás de alimentação", () => {
  const gas = { ...ficha, categoriaNome: "Alimentação", descricao: "Segmento: Gás de cozinha." }
  expect(corresponde(gas, "gas")).toBe(true)
  expect(corresponde(gas, "alimentação")).toBe(false)
  expect(segmento({ ...gas, reivindicado: true })).toBe("Alimentação")
})
it("busca na descrição validada e preserva o texto da ficha reivindicada", () => {
  const n = {
    ...ficha,
    descricao: "Segmento: Ar-condicionado. Instalação e limpeza de ar-condicionado.",
  }
  expect(descricao(n)).toBe("Instalação e limpeza de ar-condicionado.")
  expect(corresponde(n, "limpar o split")).toBe(true)
  expect(descricao(ficha)).toBeNull()
  expect(descricao({ ...n, reivindicado: true })).toBe(n.descricao)
  expect(corresponde({ ...ficha, descricao: "Segmento: Gás de cozinha." }, "acabou o gás")).toBe(
    true,
  )
})
it("casa o plural com o singular nos dois sentidos", () => {
  const marcenaria = { ...ficha, descricao: "Móvel sob medida, montagem e reparo." }
  for (const termo of ["móveis", "móvel", "montar móveis"]) {
    expect(corresponde(marcenaria, termo), termo).toBe(true)
  }
  const montador = { ...ficha, descricao: "Montagem de móveis e instalações." }
  for (const termo of ["móvel", "móveis", "móvei", "instalação"]) {
    expect(corresponde(montador, termo), termo).toBe(true)
  }
  expect(corresponde({ ...ficha, descricao: "Conserto de celular." }, "móveis")).toBe(false)
})
