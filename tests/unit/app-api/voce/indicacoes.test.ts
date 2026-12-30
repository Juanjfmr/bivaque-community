import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { GET } from "web/app/api/app/voce/indicacoes/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const rpc = vi.fn()
const pedido = () => new NextRequest("http://localhost:3000/api/app/voce/indicacoes")

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: "20000000-0000-4000-8000-000000000001", email: "ana@example.invalid" },
    cliente: { rpc },
    cabecalhos: {},
  } as never)
})

describe("GET /api/app/voce/indicacoes", () => {
  it("devolve só os campos da própria indicação, com o nome da categoria", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          id: "i1",
          nota: "Boa entrega",
          bairro: null,
          dia: "2026-12-20",
          mostrarBairro: false,
          notaOcultada: false,
          negocioId: "n1",
          negocio: "Doce Aroma",
          categoria: "alimentacao",
          autor: "não pode sair",
        },
      ],
      error: null,
    })
    const resposta = await GET(pedido())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({
      indicacoes: [
        {
          id: "i1",
          nota: "Boa entrega",
          bairro: null,
          dia: "2026-12-20",
          mostrarBairro: false,
          notaOcultada: false,
          negocioId: "n1",
          negocio: "Doce Aroma",
          categoriaNome: "Alimentação",
        },
      ],
    })
    expect(rpc).toHaveBeenCalledWith("list_my_provider_referrals")
  })

  it("sem sessão é 401 e falha do banco é 503", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000" } })
    expect((await GET(pedido())).status).toBe(503)
    vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await GET(pedido())).status).toBe(401)
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
