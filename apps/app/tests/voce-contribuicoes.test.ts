import { QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { lerMinhasIndicacoes } from "@/lib/dados/indicacoes"
import { excluirAnuncio } from "@/lib/dados/mercado"
import { lerNegocios } from "@/lib/dados/negocios"
import { lerBairro, salvarBairro } from "@/lib/dados/voce"
import { acaoInversa } from "@/src/desapegos/anuncio"
import { chaveDoAnuncio } from "@/src/desapegos/consulta"
import { esquecerAnuncio } from "@/src/desapegos/situacao"
import { desfazerPublicacao } from "@/src/navegacao/desfazer-publicacao"
import { abaDasContribuicoes, caminhoDasContribuicoes } from "@/src/voce/abas-das-contribuicoes"
import { chaveDosDesapegosSalvos, chaveDosMeusDesapegos } from "@/src/voce/consulta"

const CONTA = "a".repeat(32)
const OUTRA = "b".repeat(32)

function responder(corpo: unknown, status = 200) {
  const buscar = vi.fn(async () => new Response(JSON.stringify(corpo), { status }))
  vi.stubGlobal("fetch", buscar)
  return () => buscar.mock.calls[0] as unknown as [string, RequestInit]
}

afterEach(() => vi.unstubAllGlobals())

describe("contribuições: o que vai e volta do servidor", () => {
  const indicacao = {
    id: "i1",
    nota: null,
    bairro: null,
    dia: "2026-12-10",
    mostrarBairro: false,
    notaOcultada: false,
    negocioId: "n1",
    negocio: "Climatiza",
    categoriaNome: "Assistência técnica",
  }

  it("lê só as próprias indicações e recusa corpo torto", async () => {
    const chamada = responder({ indicacoes: [{ ...indicacao, familia: "vazou" }] })
    expect(await lerMinhasIndicacoes()).toEqual([indicacao])
    expect(chamada()[0]).toBe("/api/app/voce/indicacoes")
    for (const corpo of [{}, { indicacoes: [{ ...indicacao, negocioId: "" }] }]) {
      responder(corpo)
      await expect(lerMinhasIndicacoes()).rejects.toBeInstanceOf(FalhaDaApi)
    }
  })

  it("exclui o desapego e só acredita quando o servidor confirma", async () => {
    const chamada = responder({ removido: true })
    await excluirAnuncio("a/1")
    expect(chamada()[0]).toBe("/api/app/mercado/a%2F1")
    expect(chamada()[1].method).toBe("DELETE")
    responder({})
    await expect(excluirAnuncio("a1")).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("lê, muda e apaga o bairro do próprio perfil", async () => {
    responder({ bairro: "Centro", cidadeIbge: "1302603" })
    expect(await lerBairro()).toEqual({ bairro: "Centro", cidadeIbge: "1302603" })
    const chamada = responder({ bairro: null })
    expect(await salvarBairro(null)).toBeNull()
    expect(chamada()[1]).toMatchObject({ method: "PUT", body: JSON.stringify({ bairro: null }) })
    responder({})
    await expect(lerBairro()).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("pede só os negócios salvos", async () => {
    const chamada = responder({ negocios: [], categorias: [], cidade: "Manaus", proximo: null })
    await lerNegocios({ salvos: true })
    expect(chamada()[0]).toBe("/api/app/negocios?salvos=1")
  })
})

describe("contribuições: abas e ações", () => {
  it("o endereço guarda a aba; valor desconhecido abre Indicações", () => {
    expect(caminhoDasContribuicoes("desapegos")).toBe("/voce?opcao=contribuicoes&aba=desapegos")
    expect(abaDasContribuicoes("?opcao=contribuicoes&aba=perguntas")).toBe("perguntas")
    expect(abaDasContribuicoes("?opcao=contribuicoes")).toBe("indicacoes")
    expect(abaDasContribuicoes("?aba=outra")).toBe("indicacoes")
  })

  it("Desfazer só existe quando o servidor tem o caminho de volta", () => {
    expect(acaoInversa("pause", "active")).toBe("reactivate")
    expect(acaoInversa("sell", "active")).toBe("reactivate")
    expect(acaoInversa("reactivate", "paused")).toBe("pause")
    expect(acaoInversa("reactivate", "sold")).toBe("sell")
    expect(acaoInversa("sell", "reserved")).toBeNull()
    expect(acaoInversa("reactivate", "reserved")).toBeNull()
  })

  it("o anúncio excluído sai do cache desta conta e não mexe no da outra", () => {
    const cliente = new QueryClient()
    for (const conta of [CONTA, OUTRA]) {
      cliente.setQueryData(chaveDoAnuncio(conta, "a1"), { id: "a1" })
      cliente.setQueryData(chaveDosMeusDesapegos(conta), { pages: [] })
      cliente.setQueryData(chaveDosDesapegosSalvos(conta), { pages: [] })
    }
    esquecerAnuncio(cliente, CONTA, "a1")
    expect(cliente.getQueryData(chaveDoAnuncio(CONTA, "a1"))).toBeUndefined()
    expect(cliente.getQueryData(chaveDoAnuncio(OUTRA, "a1"))).toEqual({ id: "a1" })
    expect(cliente.getQueryState(chaveDosMeusDesapegos(CONTA))?.isInvalidated).toBe(true)
    expect(cliente.getQueryState(chaveDosDesapegosSalvos(CONTA))?.isInvalidated).toBe(true)
    expect(cliente.getQueryState(chaveDosMeusDesapegos(OUTRA))?.isInvalidated).toBe(false)
  })
})

describe("desfazer a publicação", () => {
  it("exclui no servidor antes de sair da tela", async () => {
    const ordem: string[] = []
    const avisar = vi.fn()
    const feito = await desfazerPublicacao({
      excluir: async () => ordem.push("excluir"),
      sair: () => ordem.push("sair"),
      avisar,
      desfeito: "Pergunta retirada.",
      mensagem: () => "falhou",
    })
    expect(feito).toBe(true)
    expect(ordem).toEqual(["excluir", "sair"])
    expect(avisar).toHaveBeenCalledWith({ texto: "Pergunta retirada." })
  })

  it("a recusa mantém a publicação na tela e diz o que houve", async () => {
    const sair = vi.fn()
    const avisar = vi.fn()
    const feito = await desfazerPublicacao({
      excluir: () => Promise.reject(new FalhaDaApi("rede", 0)),
      sair,
      avisar,
      desfeito: "Pergunta retirada.",
      mensagem: () => "Sem conexão.",
    })
    expect(feito).toBe(false)
    expect(sair).not.toHaveBeenCalled()
    expect(avisar).toHaveBeenCalledWith({ texto: "Sem conexão.", tipo: "erro" })
  })
})
