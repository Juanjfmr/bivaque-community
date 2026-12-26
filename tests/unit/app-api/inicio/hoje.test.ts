import { NextRequest } from "next/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { GET } from "web/app/api/app/inicio/hoje/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)

function autenticar(erro: Error | null = null, comCidade = true) {
  const rpc = vi.fn(async () => ({
    data: [
      {
        id: "o1",
        provider_id: "n1",
        display_name: "Doce Aroma",
        neighborhood: "Flores",
        body: "Bolo de pote",
        price_text: null,
        mine: false,
      },
    ],
    error: erro,
  }))
  const query: Record<string, unknown> = {}
  for (const metodo of ["select", "eq", "order", "limit"]) query[metodo] = () => query
  query["maybeSingle"] = async () => ({
    data: comCidade ? { locality_id: "cidade", localities: { city_name: "Manaus" } } : null,
    error: null,
  })
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: "pessoa" },
    cliente: { from: () => query, rpc },
    cabecalhos: {},
  } as never)
  return rpc
}

const ler = () => GET(new NextRequest("http://localhost:3000/api/app/inicio/hoje"))

describe("GET /api/app/inicio/hoje", () => {
  it("devolve o que está no ar na cidade da sessão", async () => {
    const rpc = autenticar()
    expect(await (await ler()).json()).toEqual({
      ofertas: [
        {
          id: "o1",
          negocio: "n1",
          nome: "Doce Aroma",
          bairro: "Flores",
          texto: "Bolo de pote",
          preco: null,
          minha: false,
        },
      ],
    })
    expect(rpc).toHaveBeenCalledWith("list_day_offers", { p_locality_id: "cidade" })
  })

  it("sem sessão é 401, sem cidade é vazio e banco fora é 503 sem detalhe", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await ler()).status).toBe(401)
    autenticar(null, false)
    expect(await (await ler()).json()).toEqual({ ofertas: [] })
    autenticar(new Error("segredo postgres"))
    const resposta = await ler()
    expect(resposta.status).toBe(503)
    expect(JSON.stringify(await resposta.json())).not.toContain("segredo")
  })
})
