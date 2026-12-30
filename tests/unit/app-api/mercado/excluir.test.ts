import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/listings/gravar-fotos", () => ({ apagarObjetos: vi.fn() }))

import { DELETE } from "web/app/api/app/mercado/[id]/_excluir"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { apagarObjetos } from "web/lib/listings/gravar-fotos"

const ID = "10000000-0000-4000-8000-000000000001"
const PESSOA = "20000000-0000-4000-8000-000000000001"
const OUTRO_ID = "10000000-0000-4000-8000-000000000009"

type Resultado = { data: unknown; error: { code: string } | null }
let lido: Resultado
let apagado: Resultado
const filtros: string[] = []

function cliente() {
  return {
    from: () => {
      let operacao = "ler"
      const q: Record<string, unknown> = {}
      q["eq"] = (coluna: string, valor: string) => {
        filtros.push(`${operacao}:${coluna}=${valor}`)
        return q
      }
      q["delete"] = () => {
        operacao = "apagar"
        return q
      }
      q["select"] = () => (operacao === "apagar" ? Promise.resolve(apagado) : q)
      q["maybeSingle"] = () => Promise.resolve(lido)
      return q
    },
  }
}

function excluir(id = ID, headers: Record<string, string> = {}) {
  return DELETE(
    new NextRequest(`http://localhost:3000/api/app/mercado/${id}`, {
      method: "DELETE",
      headers: { origin: "http://localhost:3000", "x-bivaque-app": "bivaque-spa", ...headers },
    }),
    { params: Promise.resolve({ id }) },
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("BIVAQUE_APP_ORIGINS", "")
  filtros.length = 0
  lido = {
    data: { id: ID, listing_photos: [{ path: `${ID}/a.webp` }, { path: `${OUTRO_ID}/b.webp` }] },
    error: null,
  }
  apagado = { data: [{ id: ID }], error: null }
  vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: PESSOA, email: "ana@example.invalid" },
    cliente: cliente(),
    cabecalhos: {},
  } as never)
})

describe("DELETE /api/app/mercado/[id]", () => {
  it("o dono exclui o próprio desapego e só os arquivos dele saem", async () => {
    const resposta = await excluir()
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ removido: true })
    expect(filtros).toEqual([
      `ler:id=${ID}`,
      `ler:owner_user_id=${PESSOA}`,
      "ler:kind=item",
      `apagar:id=${ID}`,
      `apagar:owner_user_id=${PESSOA}`,
    ])
    expect(vi.mocked(apagarObjetos).mock.calls[0]?.[0]).toEqual([`${ID}/a.webp`])
  })

  it("alheio, inexistente e id torto dão o mesmo 404, sem apagar arquivo", async () => {
    lido = { data: null, error: null }
    expect((await excluir()).status).toBe(404)
    expect((await excluir("torto")).status).toBe(404)
    lido = { data: { id: ID, listing_photos: [] }, error: null }
    apagado = { data: [], error: null }
    expect((await excluir()).status).toBe(404)
    expect(filtros.some((filtro) => filtro === "apagar:id=torto")).toBe(false)
    expect(apagarObjetos).not.toHaveBeenCalled()
  })

  it("anúncio ocultado pela moderação é 403 e mantém as fotos", async () => {
    apagado = { data: null, error: { code: "42501" } }
    const resposta = await excluir()
    expect(resposta.status).toBe(403)
    expect(JSON.stringify(await resposta.json())).toContain("em análise")
    expect(apagarObjetos).not.toHaveBeenCalled()
  })

  it("recusa sem o cabeçalho do app e sem sessão; falha do banco é 503", async () => {
    expect((await excluir(ID, { "x-bivaque-app": "" })).status).toBe(403)
    expect(filtros).toEqual([])
    apagado = { data: null, error: { code: "XX000" } }
    expect((await excluir()).status).toBe(503)
    vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await excluir()).status).toBe(401)
    expect(apagarObjetos).not.toHaveBeenCalled()
  })
})
