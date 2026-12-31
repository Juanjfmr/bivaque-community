import { QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { chaveDoInicio } from "@/src/inicio/consulta"
import { aplicarBairroGravado, chaveDoBairro, lerBairroDaConta } from "@/src/voce/consulta"

const CONTA = "a".repeat(32)

const inicio = {
  cidade: "Manaus",
  perguntas: [],
  eventos: [],
  anuncios: [],
  negocios: [],
  totalDeNegocios: null,
  negociosDoBairro: null,
  grupos: [],
  proximo: null,
  lente: "cidade",
  bairro: "Centro",
  chegada: null,
}

function pagina(partes: Record<string, unknown> = {}) {
  return { ...inicio, ...partes }
}

afterEach(() => vi.unstubAllGlobals())

describe("bairro da conta", () => {
  it("o bairro novo vale na hora e o Início guardado com o antigo sai, só desta conta", () => {
    const cliente = new QueryClient()
    const outra = "b".repeat(32)
    for (const conta of [CONTA, outra]) {
      cliente.setQueryData(chaveDoInicio(conta, "cidade"), { pages: [pagina()], pageParams: [1] })
      cliente.setQueryData(chaveDoBairro(conta), { cidade: "Manaus", bairro: "Centro", lido: true })
    }
    const doSino = ["avisos", CONTA, "sino"]
    cliente.setQueryData(doSino, { naoLidos: 2 })
    for (const area of ["negocios", "perguntas", "busca", "avisos"]) {
      for (const conta of [CONTA, outra]) cliente.setQueryData([area, conta, "lista"], [area])
    }
    aplicarBairroGravado(cliente, CONTA, null)
    /* selo e filtro da vila não podem sobrar no cache de quem trocou de bairro */
    expect(cliente.getQueryData(doSino)).toBeDefined()
    for (const area of ["negocios", "perguntas", "busca", "avisos"]) {
      expect(cliente.getQueryData([area, CONTA, "lista"])).toBeUndefined()
      expect(cliente.getQueryData([area, outra, "lista"])).toBeDefined()
    }
    expect(cliente.getQueryData(chaveDoBairro(CONTA))).toMatchObject({ bairro: null })
    expect(cliente.getQueryData(chaveDoInicio(CONTA, "cidade"))).toBeUndefined()
    expect(cliente.getQueryData(chaveDoBairro(outra))).toMatchObject({ bairro: "Centro" })
    expect(cliente.getQueryData(chaveDoInicio(outra, "cidade"))).toBeDefined()
  })

  it("reaproveita o Início já lido no cache, sem chamar a rede de novo", async () => {
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDoInicio(CONTA, "cidade"), {
      pages: [pagina({ bairro: "Compensa" })],
      pageParams: [1],
    })
    await expect(lerBairroDaConta(cliente, CONTA)).resolves.toEqual({
      cidade: "Manaus",
      bairro: "Compensa",
      lido: true,
    })
    expect(fetch).not.toHaveBeenCalled()
  })

  it("sem Início no cache, lê uma vez pela rota do Início", async () => {
    const fetch = vi.fn(
      async (_url: string) => new Response(JSON.stringify(inicio), { status: 200 }),
    )
    vi.stubGlobal("fetch", fetch)
    await expect(lerBairroDaConta(new QueryClient(), CONTA)).resolves.toEqual({
      cidade: "Manaus",
      bairro: "Centro",
      lido: true,
    })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/app/inicio")
  })

  it("falha de rede sobe como falha, não como bairro vazio", async () => {
    const erro = new TypeError("offline")
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw erro
      }),
    )
    await expect(lerBairroDaConta(new QueryClient(), CONTA)).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("bairro em branco na resposta vira null", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(inicio), { status: 200 })),
    )
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDoInicio(CONTA, "bairro"), {
      pages: [pagina({ bairro: "   " })],
      pageParams: [1],
    })
    await expect(lerBairroDaConta(cliente, CONTA)).resolves.toMatchObject({ bairro: null })
  })
})
