import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  buscarBairroPeloCep,
  cepComTraco,
  mensagemDaFalhaDoCep,
  mensagemDoCep,
  numerosDoCep,
} from "@/lib/dados/cep"

function responder(corpo: unknown, status = 200) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(corpo), { status }))
  vi.stubGlobal("fetch", fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

describe("bairro pelo CEP", () => {
  it("formata enquanto a pessoa escreve e corta o que passa de oito", () => {
    expect(cepComTraco("69078")).toBe("69078")
    expect(cepComTraco("690780")).toBe("69078-0")
    expect(numerosDoCep("69.078-000 9")).toBe("69078000")
  })

  it("manda o CEP no corpo, nunca no endereço", async () => {
    const fetch = responder({ estado: "achado", bairro: "Flores" })
    expect(await buscarBairroPeloCep("69078000")).toEqual({ estado: "achado", bairro: "Flores" })
    const [url, opcoes] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe("/api/app/cep")
    expect(JSON.parse(String(opcoes.body))).toEqual({ cep: "69078000" })
  })

  it("explica cada resposta que não dá num bairro", () => {
    expect(
      mensagemDoCep({ estado: "outra-cidade", cidade: "Belém", uf: "PA", esperada: "Manaus" }),
    ).toBe("Esse CEP é de Belém, PA. Aqui vale um CEP de Manaus.")
    expect(mensagemDoCep({ estado: "nao-encontrado" })).toBe(
      "Não achamos esse CEP. Confira os números ou escreva o bairro.",
    )
    expect(mensagemDoCep({ estado: "sem-bairro" })).toContain("Escreva o nome")
  })

  it("resposta torta é falha, e toda falha manda escrever o bairro", async () => {
    responder({ estado: "achado" })
    await expect(buscarBairroPeloCep("69078000")).rejects.toBeInstanceOf(FalhaDaApi)
    for (const falha of [
      new FalhaDaApi("limite", 429),
      new FalhaDaApi("rede", 0),
      new FalhaDaApi("indisponivel", 503),
    ]) {
      expect(mensagemDaFalhaDoCep(falha)).toContain("Escreva o bairro")
    }
  })
})
