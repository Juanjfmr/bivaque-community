import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import {
  PUT as marcar,
  DELETE as tirar,
} from "web/app/api/app/perguntas/[id]/respostas/[respostaId]/util/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const USER = "20000000-0000-4000-8000-000000000001"
const ID = "90000000-0000-4000-8000-000000000001"
const RESPOSTA = "d0000000-0000-4000-8000-000000000010"

function requisicao(method: string, extras: Record<string, string> = {}) {
  return new NextRequest(
    `http://localhost:3000/api/app/perguntas/${ID}/respostas/${RESPOSTA}/util`,
    {
      method,
      headers: { origin: "http://localhost:3000", "x-bivaque-app": "bivaque-spa", ...extras },
    },
  )
}
const contexto = (respostaId = RESPOSTA) => ({ params: Promise.resolve({ id: ID, respostaId }) })

function banco(opcoes: { visivel?: boolean; erro?: { code: string; message: string } } = {}) {
  const filtros: unknown[][] = []
  const gravados: unknown[] = []
  const erro = opcoes.erro ?? null
  const from = vi.fn((tabela: string) => {
    const leitura = {
      eq: (coluna: string, valor: unknown) => {
        filtros.push([tabela, coluna, valor])
        return leitura
      },
      maybeSingle: async () => ({
        data: opcoes.visivel === false ? null : { id: RESPOSTA },
        error: null,
      }),
    }
    return {
      select: () => leitura,
      insert: async (valor: unknown) => {
        gravados.push([tabela, valor])
        return { error: erro }
      },
      delete: () => ({
        eq: async (coluna: string, valor: unknown) => {
          gravados.push([tabela, "delete", coluna, valor])
          return { error: erro }
        },
      }),
    }
  })
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: USER, email: null, appMetadata: {} },
    cliente: { from },
    cabecalhos: {},
  } as never)
  return { from, filtros, gravados }
}

beforeEach(() => vi.clearAllMocks())

describe("Útil na resposta", () => {
  it("recusa sem sessão antes de tocar no banco", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await marcar(requisicao("PUT"), contexto())).status).toBe(401)
    expect((await tirar(requisicao("DELETE"), contexto())).status).toBe(401)
  })

  it("exige a porta do app na escrita por cookie", async () => {
    const { from } = banco()
    const fora = requisicao("PUT", { origin: "https://evil.example.invalid" })
    expect((await marcar(fora, contexto())).status).toBe(403)
    expect((await tirar(requisicao("DELETE", { "x-bivaque-app": "" }), contexto())).status).toBe(
      403,
    )
    expect(from).not.toHaveBeenCalled()
  })

  it("marca com a pessoa da sessão, conferindo a pergunta, e devolve só o estado", async () => {
    const { filtros, gravados } = banco()
    const resposta = await marcar(requisicao("PUT"), contexto())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ util: true })
    expect(filtros).toContainEqual(["recommendation_replies", "request_id", ID])
    expect(gravados).toEqual([
      ["recommendation_reply_useful", { user_id: USER, reply_id: RESPOSTA }],
    ])
  })

  it("marcar duas vezes é o mesmo estado", async () => {
    banco({ erro: { code: "23505", message: "duplicate" } })
    expect((await marcar(requisicao("PUT"), contexto())).status).toBe(200)
  })

  it("tirar a marca não depende de a resposta ainda existir", async () => {
    const { gravados } = banco({ visivel: false })
    const resposta = await tirar(requisicao("DELETE"), contexto())
    expect(await resposta.json()).toEqual({ util: false })
    expect(gravados).toEqual([["recommendation_reply_useful", "delete", "reply_id", RESPOSTA]])
  })

  it("resposta fora do alcance ou id torto é 404, sem gravar", async () => {
    const { gravados } = banco({ visivel: false })
    expect((await marcar(requisicao("PUT"), contexto())).status).toBe(404)
    expect((await marcar(requisicao("PUT"), contexto("x"))).status).toBe(404)
    expect(gravados).toEqual([])
  })

  it("a recusa da policy é 403 sem a mensagem do Postgres; falha do banco é 503", async () => {
    banco({ erro: { code: "42501", message: "new row violates row-level security" } })
    const recusa = await marcar(requisicao("PUT"), contexto())
    expect(recusa.status).toBe(403)
    expect(JSON.stringify(await recusa.json())).not.toContain("row-level")
    banco({ erro: { code: "XX000", message: "boom" } })
    expect((await marcar(requisicao("PUT"), contexto())).status).toBe(503)
  })
})
