import { QueryClient, QueryObserver } from "@tanstack/react-query"
import { describe, expect, it, vi } from "vitest"
import { relerAoReconectar } from "@/src/sessao/cache"

async function observar(cliente: QueryClient, chave: string, ler: () => Promise<unknown>) {
  const parar = new QueryObserver(cliente, {
    queryKey: [chave],
    queryFn: ler,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  }).subscribe(() => {})
  await vi.waitFor(() => expect(cliente.getQueryState([chave])?.fetchStatus).toBe("idle"))
  return parar
}

describe("a internet voltou", () => {
  it("relê o que falhou e está na tela; o que já leu fica como está (negativo)", async () => {
    const cliente = new QueryClient()
    const alvo = new EventTarget()
    const parar = relerAoReconectar(cliente, alvo)
    const falhou = vi.fn().mockRejectedValueOnce(new Error("rede")).mockResolvedValue("ok")
    const leu = vi.fn().mockResolvedValue("ok")
    const saidas = [await observar(cliente, "falhou", falhou), await observar(cliente, "leu", leu)]
    expect(cliente.getQueryState(["falhou"])?.status).toBe("error")

    alvo.dispatchEvent(new Event("online"))
    await vi.waitFor(() => expect(cliente.getQueryData(["falhou"])).toBe("ok"))
    expect(falhou).toHaveBeenCalledTimes(2)
    expect(leu).toHaveBeenCalledTimes(1)

    parar()
    alvo.dispatchEvent(new Event("online"))
    expect(falhou).toHaveBeenCalledTimes(2)
    for (const sair of saidas) sair()
    cliente.clear()
  })
})
