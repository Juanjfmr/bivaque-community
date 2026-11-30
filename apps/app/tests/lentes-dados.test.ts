import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { lerInicio } from "@/lib/dados/inicio"

/**
 * A porta do Início com lente (V1-002): a lente vai à URL só quando pedida, e a
 * resposta traz a lente efetiva, o bairro do próprio membro e a chegada recente.
 * Resposta fora do contrato é falha de serviço, nunca tela vazia.
 */

afterEach(() => vi.unstubAllGlobals())

const corpo = {
  cidade: "Porto Velho",
  perguntas: [],
  eventos: [],
  anuncios: [],
  negocios: [],
  grupos: [],
  proximo: null,
  lente: "bairro",
  bairro: "Centro",
  chegada: { data: "2026-11-20" },
}

function responder(valor: unknown) {
  const fetch = vi.fn(
    async (_url: string, _opcoes?: unknown) => new Response(JSON.stringify(valor)),
  )
  vi.stubGlobal("fetch", fetch)
  return fetch
}

describe("lerInicio com lente", () => {
  it("sem lente pedida, a chamada é a de sempre (sem query)", async () => {
    const fetch = responder(corpo)
    await lerInicio()
    expect(fetch).toHaveBeenCalledWith("/api/app/inicio", expect.anything())
  })

  it("lente Bairro vai à URL", async () => {
    const fetch = responder(corpo)
    await lerInicio({ lente: "bairro" })
    expect(fetch).toHaveBeenCalledWith("/api/app/inicio?lente=bairro", expect.anything())
  })

  it("lente Cidade não gera query: a URL é a mesma de quando não há lente (negativo)", async () => {
    const fetch = responder({ ...corpo, lente: "cidade", bairro: null, chegada: null })
    await lerInicio({ lente: "cidade" })
    expect(fetch).toHaveBeenCalledWith("/api/app/inicio", expect.anything())
    expect(fetch.mock.calls[0]?.[0]).not.toContain("?")
  })

  it("devolve lente efetiva, bairro do membro e chegada recente", async () => {
    responder(corpo)
    const dados = await lerInicio({ lente: "bairro" })
    expect(dados).toMatchObject({
      lente: "bairro",
      bairro: "Centro",
      chegada: { data: "2026-11-20" },
    })
  })

  it("resposta sem bairro nem chegada traz null, não erro (negativo: a opção some)", async () => {
    responder({ ...corpo, lente: "cidade", bairro: null, chegada: null })
    const dados = await lerInicio()
    expect(dados.bairro).toBeNull()
    expect(dados.chegada).toBeNull()
    expect(dados.lente).toBe("cidade")
  })

  it("lente fora do contrato no corpo é falha de serviço (negativo)", async () => {
    responder({ ...corpo, lente: "vila" })
    await expect(lerInicio()).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("chegada com data que não é texto é falha de serviço (negativo)", async () => {
    responder({ ...corpo, chegada: { data: 20261120 } })
    await expect(lerInicio()).rejects.toBeInstanceOf(FalhaDaApi)
  })
})
