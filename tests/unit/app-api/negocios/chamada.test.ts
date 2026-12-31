import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { DELETE, POST } from "web/app/api/app/negocios/[id]/chamada/route"
import { GET as lerIndicacoes } from "web/app/api/app/negocios/[id]/indicacoes/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

const id = "10000000-0000-4000-8000-000000000001"
const rpc = vi.fn()
const contexto = { params: Promise.resolve({ id }) }
const headers = { origin: "http://localhost:3200", "x-bivaque-app": "bivaque-spa" }

function req(method: string, cabecalhos: HeadersInit = headers) {
  return new NextRequest(`http://localhost:3000/api/app/negocios/${id}/chamada`, {
    method,
    headers: cabecalhos,
  })
}

beforeEach(() => {
  rpc.mockReset()
  vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    cliente: { rpc },
  } as never)
})

describe("a última chamada a um negócio", () => {
  it("registra e esquece só pela sessão, sem levar pessoa nem mensagem", async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null })
    const registrada = await POST(req("POST"), contexto)
    expect(await registrada.json()).toEqual({ chamou: true })
    expect(rpc).toHaveBeenLastCalledWith("register_provider_call", { p_provider_id: id })

    rpc.mockResolvedValueOnce({ data: null, error: null })
    const esquecida = await DELETE(req("DELETE"), contexto)
    expect(await esquecida.json()).toEqual({ chamou: false })
    expect(rpc).toHaveBeenLastCalledWith("dismiss_provider_call", { p_provider_id: id })
  })

  it("recusa sem sessão, de fora do app e com id torto, sem tocar o banco", async () => {
    expect((await POST(req("POST", { origin: "https://fora.example" }), contexto)).status).toBe(403)
    const torto = { params: Promise.resolve({ id: "x" }) }
    expect((await POST(req("POST"), torto)).status).toBe(404)
    vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
      estado: "recusada",
      sessao: { motivo: "sem-credencial" },
    } as never)
    expect((await POST(req("POST"), contexto)).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([
    ["P0002", 404],
    ["42501", 403],
    ["XX000", 503],
  ])("erro %s do banco vira %i", async (code, status) => {
    rpc.mockResolvedValue({ data: null, error: { code, message: "boom" } })
    expect((await POST(req("POST"), contexto)).status).toBe(status)
  })
})

describe("a página do negócio pergunta se deu certo", () => {
  const pagina = {
    total: 0,
    situacao: "nenhuma",
    podeIndicar: true,
    podeEditar: false,
    podeEscreverNota: true,
    minhaIndicacao: null,
    indicacoes: [],
    proximo: null,
  }

  it.each([
    ["chamada aberta", { data: true, error: null }, true],
    ["sem chamada", { data: false, error: null }, false],
    ["falha na leitura", { data: null, error: { message: "boom" } }, false],
  ])("%s", async (_caso, resposta, chamou) => {
    rpc.mockImplementation(async (nome: string) =>
      nome === "my_open_provider_call" ? resposta : { data: pagina, error: null },
    )
    const lida = await lerIndicacoes(req("GET"), contexto)
    expect(lida.status).toBe(200)
    expect(await lida.json()).toEqual({ ...pagina, chamou })
  })
})
