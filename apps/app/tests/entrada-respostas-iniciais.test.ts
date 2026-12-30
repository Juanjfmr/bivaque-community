import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  acharBairros,
  bairroEscrito,
  carregarBairros,
  primeirosBairros,
  vilaDaCidade,
} from "@/src/entrada/bairros"
import { acharCidades, carregarCidadesDoBrasil } from "@/src/entrada/cidades"
import { CONHECIDAS, ufDoCodigo } from "@/src/entrada/cidades-conhecidas"
import {
  destinoDoPedido,
  encerrarRespostas,
  guardarRespostas,
  lerRespostas,
  mudancasDasRespostas,
  nomeDoPedido,
  precisaDeTexto,
  respostasPendentes,
} from "@/src/entrada/respostas-iniciais"
import { bairroParaPublicar } from "@/src/voce/vila-militar"

const CHAVE = "bivaque:entrada-respostas"
const guardado = new Map<string, string>()
const RECIFE = { cidade: "Recife", uf: "PE", cidadeIbge: "2611606", momento: "morando" }

beforeEach(() => {
  guardado.clear()
  vi.stubGlobal("sessionStorage", {
    getItem: (chave: string) => guardado.get(chave) ?? null,
    setItem: (chave: string, valor: string) => guardado.set(chave, valor),
    removeItem: (chave: string) => guardado.delete(chave),
  })
})
afterEach(() => vi.unstubAllGlobals())

it("guarda só escolhas: nenhum campo recebe CPF, e-mail, código ou chave", () => {
  guardarRespostas({ ...RECIFE, precisa: "conserto", via: "cpf" })
  expect(Object.keys(JSON.parse(guardado.get(CHAVE) ?? "{}")).sort()).toEqual(
    [
      "bairro",
      "cidade",
      "cidadeIbge",
      "dataChegada",
      "dataSaida",
      "destinoIbge",
      "escopo",
      "momento",
      "precisa",
      "uf",
      "via",
    ].sort(),
  )
  // o que alguém pusesse à mão no armazenamento não volta para o app
  guardado.set(CHAVE, JSON.stringify({ cidade: "Recife", cpf: "000", email: "a@exemplo.com" }))
  expect(lerRespostas()).not.toHaveProperty("cpf")
  expect(lerRespostas()).not.toHaveProperty("email")
})

it("leva cidade, momento e via para o rascunho sem inventar verificação", () => {
  const mudancas = mudancasDasRespostas(guardarRespostas({ ...RECIFE, via: "militar" }))
  expect(mudancas).toMatchObject({
    etapa: "vinculo",
    convite: false,
    cidade: "Recife",
    cidadeIbge: "2611606",
    momento: "morando",
  })
  expect(mudancas).not.toHaveProperty("verificacao")
  expect(mudancas).not.toHaveProperty("aceitePendente")
})

it("no convite não leva a cidade: ela vem de quem convidou", () => {
  expect(mudancasDasRespostas(guardarRespostas({ ...RECIFE, via: "familiar" }))).toEqual({
    etapa: "vinculo",
    convite: true,
  })
})

it("sem resposta não há o que levar, e o que já foi levado não volta", () => {
  expect(respostasPendentes()).toBeNull()
  guardarRespostas(RECIFE)
  expect(respostasPendentes()).not.toBeNull()
  guardarRespostas({ escopo: "conta-a" })
  expect(respostasPendentes()).toBeNull()
})

it("abre no que a pessoa pediu, e só para a conta que respondeu", () => {
  guardarRespostas({ precisa: "comida", escopo: "conta-a" })
  expect(encerrarRespostas("conta-a")).toBe(destinoDoPedido("comida"))
  expect(guardado.has(CHAVE)).toBe(false)

  guardarRespostas({ precisa: "comida", escopo: "conta-a" })
  expect(encerrarRespostas("conta-b")).toBeNull()
  expect(guardado.has(CHAVE)).toBe(false)
})

it("o pedido escrito vira busca escapada; pedido vazio ou desconhecido não leva a lugar nenhum", () => {
  const pedido = precisaDeTexto("  chaveiro & cópia ")
  expect(nomeDoPedido(pedido)).toBe("chaveiro & cópia")
  expect(destinoDoPedido(pedido)).toBe("/busca?q=chaveiro%20%26%20c%C3%B3pia")
  expect(destinoDoPedido("")).toBeNull()
  expect(destinoDoPedido("https://exemplo.com")).toBeNull()
})

it("leva o bairro só de quem já mora; não dizer é não ter bairro", () => {
  const morando = guardarRespostas({ ...RECIFE, bairro: "Boa Viagem" })
  expect(mudancasDasRespostas(morando)).toMatchObject({ bairro: "Boa Viagem" })
  expect(mudancasDasRespostas({ ...morando, bairro: "" })).toMatchObject({ bairro: null })
  const chegando = { ...morando, momento: "chegando", dataChegada: "2999-01-01" }
  expect(mudancasDasRespostas(chegando)).toMatchObject({ bairro: null })
  expect(mudancasDasRespostas({ ...morando, via: "familiar" })).not.toHaveProperty("bairro")
})

it("acha qualquer cidade do Brasil, sem acento, com o estado no fim ou uma letra trocada", async () => {
  const cidades = await carregarCidadesDoBrasil()
  expect(cidades).toHaveLength(5571)
  expect(acharCidades("belem", cidades)[0]).toEqual({ nome: "Belém", uf: "PA" })
  expect(acharCidades("santa maria", cidades)[0]).toEqual({ nome: "Santa Maria", uf: "RS" })
  expect(acharCidades("belem al", cidades)[0]).toEqual({ nome: "Belém", uf: "AL" })
  expect(acharCidades("manaos", cidades)[0]).toEqual({ nome: "Manaus", uf: "AM" })
  expect(acharCidades("man", cidades)).toHaveLength(6)
  expect(acharCidades("m", cidades)).toEqual([])
  expect(acharCidades("xyzwq", cidades)).toEqual([])
  // sem a lista do Brasil, as conhecidas ainda respondem
  expect(acharCidades("rio", CONHECIDAS)[0]?.nome).toMatch(/^Rio/)
})

it("acha o bairro da cidade e oferece a vila só em Manaus", async () => {
  const manaus = await carregarBairros(ufDoCodigo("1302603"), "1302603")
  const vila = vilaDaCidade("1302603")
  expect(primeirosBairros("1302603", manaus)).toEqual([
    "São Lázaro",
    "Betânia",
    "Parque 10",
    "Japiim",
  ])
  expect(acharBairros("parque dez", manaus, vila)).toEqual(["Parque 10"])
  expect(acharBairros("sao laz", manaus, vila)).toEqual(["São Lázaro"])
  expect(acharBairros("vila militar", manaus, vila)).toEqual(["Vila Ajuricaba"])
  expect(vilaDaCidade("2611606")).toBeNull()
  const recife = await carregarBairros(ufDoCodigo("2611606"), "2611606")
  expect(acharBairros("boa via", recife, null)).toEqual(["Boa Viagem"])
  expect(await carregarBairros("", "9999999")).toEqual([])
})

it("CEP e CPF não passam por bairro", () => {
  expect(bairroEscrito("  Parque   10 ")).toBe("Parque 10")
  for (const texto of ["69078-000", "529.982.247-25", "Rua 69078000", "a", "x".repeat(81)])
    expect(bairroEscrito(texto)).toBe("")
})

it("vila militar não vai pronta para texto que outras famílias leem", () => {
  expect(bairroParaPublicar("Vila Ajuricaba")).toBeNull()
  expect(bairroParaPublicar("Vila Militar")).toBeNull()
  expect(bairroParaPublicar("São Lázaro")).toBe("São Lázaro")
  expect(bairroParaPublicar(null)).toBeNull()
})
