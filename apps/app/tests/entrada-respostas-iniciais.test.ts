import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { acharConhecidas } from "@/src/entrada/cidades-conhecidas"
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

it("completa a cidade sem acento e põe antes a que começa pelo texto", () => {
  expect(acharConhecidas("belem")).toEqual([{ nome: "Belém", uf: "PA" }])
  expect(acharConhecidas("rio")[0]?.nome).toMatch(/^Rio/)
  expect(acharConhecidas("m")).toEqual([])
  expect(acharConhecidas("xyzwq")).toEqual([])
})
