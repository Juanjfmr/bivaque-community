import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/app/api/app/mercado/_comum", () => ({ fotosDeCapa: vi.fn() }))

import { GET } from "web/app/api/app/inicio/novidades/route"
import { fotosDeCapa } from "web/app/api/app/mercado/_comum"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const ONTEM = new Date(Date.now() - 86_400_000).toISOString()

function autenticar({ cidade = true, falha = "" } = {}) {
  const filtros: unknown[][] = []
  const rpc = vi.fn(async (nome: string, _argumentos?: Record<string, unknown>) => {
    if (nome === falha) return { data: null, error: new Error("segredo postgres") }
    if (nome === "get_profile_neighborhood") return { data: "centro", error: null }
    return {
      data: [
        { request_id: "p", reply_id: "r", title: "Quem?", author_id: "outra", reason: "minha" },
      ],
      error: null,
    }
  })
  const tabelas: Record<string, unknown> = {
    locality_memberships: cidade
      ? { locality_id: "cidade", localities: { city_name: "Manaus" } }
      : null,
    listings: [
      { id: "novo", title: "Mesa", price_cents: 1000, neighborhood: "Flores" },
      { id: "perto", title: "Berço", price_cents: 0, neighborhood: "Centro " },
    ],
    profiles: [{ user_id: "outra", display_name: "Família Alves" }],
  }
  const from = (tabela: string) => {
    const query: Record<string, unknown> = {}
    for (const metodo of ["select", "eq", "neq", "gt", "or", "in", "order", "limit"])
      query[metodo] = (...args: unknown[]) => {
        filtros.push([tabela, metodo, ...args])
        return query
      }
    const resposta = { data: tabelas[tabela], error: tabela === falha ? new Error("x") : null }
    query["maybeSingle"] = async () => resposta
    // biome-ignore lint/suspicious/noThenProperty: reproduz o builder do PostgREST
    query["then"] = (resolve: (valor: unknown) => void) => resolve(resposta)
    return query
  }
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: "pessoa" },
    cliente: { from, rpc },
    cabecalhos: {},
  } as never)
  return { filtros, rpc }
}

const ler = (consulta: string) =>
  GET(new NextRequest(`http://localhost:3000/api/app/inicio/novidades${consulta}`))

beforeEach(() => {
  resolver.mockReset()
  vi.mocked(fotosDeCapa).mockReset().mockResolvedValue(new Map())
})

describe("GET /api/app/inicio/novidades", () => {
  it("devolve a resposta nova e o desapego do bairro, sem o próprio anúncio", async () => {
    const { filtros, rpc } = autenticar()
    const resposta = await ler(`?desde=${ONTEM}`)
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({
      pergunta: {
        id: "p",
        resposta: "r",
        titulo: "Quem?",
        motivo: "minha",
        autor: "Família Alves",
      },
      desapego: {
        id: "perto",
        titulo: "Berço",
        precoCentavos: 0,
        bairro: "Centro ",
        perto: true,
        foto: null,
      },
    })
    expect(rpc).toHaveBeenCalledWith("latest_question_news", {
      p_locality_id: "cidade",
      p_since: ONTEM,
    })
    expect(filtros).toContainEqual(["listings", "neq", "owner_user_id", "pessoa"])
    expect(filtros).toContainEqual(["listings", "gt", "created_at", ONTEM])
  })

  it("limita a 60 dias quem ficou muito tempo fora", async () => {
    const { rpc } = autenticar()
    await ler("?desde=2020-01-01T00:00:00.000Z")
    const desde = Date.parse(String(rpc.mock.calls[0]?.[1]?.["p_since"]))
    expect(Date.now() - desde).toBeLessThan(61 * 86_400_000)
  })

  it.each(["", "?desde=ontem", "?desde=2999-01-01T00:00:00Z", "?desde=2026-01-01"])(
    "recusa %s antes do banco",
    async (consulta) => {
      const { rpc } = autenticar()
      expect((await ler(consulta)).status).toBe(400)
      expect(rpc).not.toHaveBeenCalled()
    },
  )

  it("sem sessão é 401, sem cidade 403 e falha do banco 503 sem detalhe", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await ler(`?desde=${ONTEM}`)).status).toBe(401)
    autenticar({ cidade: false })
    expect((await ler(`?desde=${ONTEM}`)).status).toBe(403)
    autenticar({ falha: "latest_question_news" })
    const resposta = await ler(`?desde=${ONTEM}`)
    expect(resposta.status).toBe(503)
    expect(JSON.stringify(await resposta.json())).not.toContain("segredo")
  })
})
