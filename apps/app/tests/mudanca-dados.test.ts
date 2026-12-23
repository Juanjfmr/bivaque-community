import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { lerMudanca, salvarMes, salvarPasso } from "@/lib/dados/mudanca"

function responder(corpo: unknown, status = 200) {
  const buscar = vi.fn(async () => new Response(JSON.stringify(corpo), { status }))
  vi.stubGlobal("fetch", buscar)
  return buscar
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("porta da Minha Mudança", () => {
  it("lê o estado do servidor pelo GET /api/app/mudanca", async () => {
    const buscar = responder({ mes: "03/2027", feitos: ["g1a"], dispensados: ["g1b"] })
    expect(await lerMudanca()).toEqual({ mes: "03/2027", feitos: ["g1a"], dispensados: ["g1b"] })
    const [caminho, init] = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(caminho).toBe("/api/app/mudanca")
    expect(init.method).toBe("GET")
  })

  it("manda PATCH estrito para o mês e para o passo", async () => {
    const buscar = responder({ mes: null, feitos: ["g1a"], dispensados: [] })
    await salvarPasso("g1a", "feito")
    const [caminho1, init1] = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(caminho1).toBe("/api/app/mudanca")
    expect(init1.method).toBe("PATCH")
    expect(JSON.parse(String(init1.body))).toEqual({ passo: "g1a", estado: "feito" })

    await salvarMes(null)
    const [, init2] = buscar.mock.calls[1] as unknown as [string, RequestInit]
    expect(JSON.parse(String(init2.body))).toEqual({ mes: null })
  })

  it("resposta fora do contrato é falha de serviço, nunca estado vazio", async () => {
    for (const corpo of [
      { mes: "3/2027", feitos: [], dispensados: [] },
      { mes: null, feitos: "g1a", dispensados: [] },
      { mes: null, feitos: ["Passo!"], dispensados: [] },
      { feitos: [], dispensados: [] },
    ]) {
      responder(corpo)
      await expect(lerMudanca()).rejects.toBeInstanceOf(FalhaDaApi)
    }
  })

  it("status de erro sobe com o código do cliente", async () => {
    responder({ erro: "escrita-indisponivel" }, 503)
    await expect(salvarMes("03/2027")).rejects.toMatchObject({ codigo: "indisponivel" })
  })
})
