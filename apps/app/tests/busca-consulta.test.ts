import { QueryClient, QueryObserver } from "@tanstack/react-query"
import { describe, expect, it, vi } from "vitest"
import type { BuscaDaCidade } from "@/lib/dados/inicio"
import { cancelarBusca, chaveDaBusca } from "@/src/busca/consulta"

const vazio: BuscaDaCidade = {
  cidade: "Manaus",
  perguntas: [],
  grupos: [],
  anuncios: [],
  negocios: [],
  guia: [],
  locais: [],
  totalDeLocais: 0,
  locaisPorTipo: false,
}

describe("chave da Busca", () => {
  it("separa a conta e o termo", () => {
    expect(chaveDaBusca("conta-a", "elet")).not.toEqual(chaveDaBusca("conta-b", "elet"))
    expect(chaveDaBusca("conta-a", "elet")).not.toEqual(chaveDaBusca("conta-a", "eletricista"))
    expect(chaveDaBusca("conta-a", "elet")).toEqual(chaveDaBusca("conta-a", "elet"))
  })

  it("resultado antigo de outro termo ou de outra conta não aparece no termo novo", () => {
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDaBusca("conta-a", "elet"), vazio)
    expect(cliente.getQueryData(chaveDaBusca("conta-a", "eletricista"))).toBeUndefined()
    expect(cliente.getQueryData(chaveDaBusca("conta-b", "elet"))).toBeUndefined()
  })
})

describe("cancelamento do pedido anterior", () => {
  it("aborta o sinal do termo que saiu de cena", async () => {
    const cliente = new QueryClient()
    let sinal: AbortSignal | undefined
    const observador = new QueryObserver(cliente, {
      queryKey: chaveDaBusca("conta-a", "elet"),
      queryFn: ({ signal }) => {
        sinal = signal
        return new Promise<BuscaDaCidade>(() => {})
      },
      retry: false,
    })
    const cancelar = observador.subscribe(() => {})
    await vi.waitFor(() => expect(sinal).toBeDefined())
    await cancelarBusca(cliente, "conta-a", "elet")
    expect(sinal?.aborted).toBe(true)
    cancelar()
  })

  it("não aborta o pedido de outro termo nem de outra conta (negativo)", async () => {
    const cliente = new QueryClient()
    let sinal: AbortSignal | undefined
    const observador = new QueryObserver(cliente, {
      queryKey: chaveDaBusca("conta-a", "elet"),
      queryFn: ({ signal }) => {
        sinal = signal
        return new Promise<BuscaDaCidade>(() => {})
      },
      retry: false,
    })
    const cancelar = observador.subscribe(() => {})
    await vi.waitFor(() => expect(sinal).toBeDefined())
    await cancelarBusca(cliente, "conta-a", "outro")
    await cancelarBusca(cliente, "conta-b", "elet")
    expect(sinal?.aborted).toBe(false)
    cancelar()
  })
})
