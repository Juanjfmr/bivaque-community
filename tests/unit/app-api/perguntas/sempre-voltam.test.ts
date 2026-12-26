import { NextRequest } from "next/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/providers/app-negocios-fotos", () => ({ primeirasFotos: vi.fn() }))

import { GET } from "web/app/api/app/perguntas/sempre-voltam/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { primeirasFotos } from "web/lib/providers/app-negocios-fotos"

const resolver = vi.mocked(resolverSessaoDaRequisicao)

function autenticar(erro: Error | null = null, comCidade = true) {
  const linha = { reply_count: 3, has_summary: false, business_count: 0, business_id: null }
  const rpc = vi.fn(async () => ({
    data: [
      {
        ...linha,
        id: "p1",
        title: "Quem limpa ar?",
        business_count: 2,
        business_id: "n1",
        business_name: "Clima",
        business_category: "casa_e_reformas",
      },
      { ...linha, id: "p2", title: "Onde levar?", reply_count: 0, has_summary: true },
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

const ler = () => GET(new NextRequest("http://localhost:3000/api/app/perguntas/sempre-voltam"))

describe("GET /api/app/perguntas/sempre-voltam", () => {
  it("devolve só o que o banco escolheu, com a cidade da sessão", async () => {
    const rpc = autenticar()
    vi.mocked(primeirasFotos).mockResolvedValue(new Map([["n1", "https://foto"]]))
    expect(await (await ler()).json()).toEqual({
      perguntas: [
        {
          id: "p1",
          titulo: "Quem limpa ar?",
          respostas: 3,
          resumo: false,
          negocios: 2,
          negocio: {
            id: "n1",
            nome: "Clima",
            categoria: "casa_e_reformas",
            foto: "https://foto",
          },
        },
        {
          id: "p2",
          titulo: "Onde levar?",
          respostas: 0,
          resumo: true,
          negocios: 0,
          negocio: null,
        },
      ],
    })
    expect(rpc).toHaveBeenCalledWith("list_recurring_questions", { p_locality_id: "cidade" })
  })

  it("foto que falha não derruba a lista", async () => {
    autenticar()
    vi.mocked(primeirasFotos).mockRejectedValue(new Error("segredo"))
    const resposta = await ler()
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).perguntas[0].negocio.foto).toBeNull()
  })

  it("sem sessão é 401, sem cidade é vazio e banco fora é 503", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await ler()).status).toBe(401)
    autenticar(null, false)
    expect(await (await ler()).json()).toEqual({ perguntas: [] })
    autenticar(new Error("segredo postgres"))
    const resposta = await ler()
    expect(resposta.status).toBe(503)
    expect(JSON.stringify(await resposta.json())).not.toContain("segredo")
  })
})
