import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// V1-004 — "Retirar minha ficha": a conta que aceitou retira a ficha indicada. O banco decide quem
// pode (withdraw_my_indicated_business devolve false para qualquer outra pessoa); a rota exige
// sessão e CSRF e responde igual para "não é sua", "não existe" e "já retirada".
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { OPTIONS as opcoes, POST as retirar } from "web/app/api/app/negocios/[id]/retirar/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const FICHA = "30000000-0000-4000-8000-0000000000c1"
const USER = "10000000-0000-4000-8000-000000000011"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
}
const contexto = (id = FICHA) => ({ params: Promise.resolve({ id }) })
const req = (cabecalhos: HeadersInit = headers, id = FICHA) =>
  new NextRequest(`http://localhost:3000/api/app/negocios/${id}/retirar`, {
    method: "POST",
    headers: cabecalhos,
  })

function autenticar(resposta: { data: unknown; error: unknown }) {
  const rpc = vi.fn(async (_nome: string, _args?: unknown) => resposta)
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: USER, email: "profissional@example.invalid", appMetadata: {} },
    cliente: { rpc, from: vi.fn() },
    cabecalhos: {},
  } as never)
  return rpc
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "chave-anonima")
})

describe("V1-004 — retirar minha ficha", () => {
  it("a conta que aceitou retira: a RPC recebe só o id da ficha e a rota responde 200", async () => {
    const rpc = autenticar({ data: true, error: null })
    const resposta = await retirar(req(), contexto())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ retirada: FICHA })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith("withdraw_my_indicated_business", { p_business_id: FICHA })
  })

  it("quem não aceitou a ficha, ficha inexistente e ficha já retirada recebem o mesmo 404", async () => {
    autenticar({ data: false, error: null })
    const alheia = await retirar(req(), contexto())
    expect(alheia.status).toBe(404)
    const corpo = await alheia.json()
    expect(corpo.erro).toBe("negocio-nao-encontrado")
    const malformado = await retirar(req(headers, "abc"), contexto("abc"))
    expect(malformado.status).toBe(404)
    expect(await malformado.json()).toEqual(corpo)
  })

  it("sem sessão é 401 e nada chega ao banco", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await retirar(req(), contexto())).status).toBe(401)
  })

  it.each([
    { ...headers, origin: "https://fora.example.invalid" },
    { ...headers, "x-bivaque-app": "errado" },
    { origin: headers.origin },
  ])("sem a porta do app (CSRF) é 403 antes do banco", async (cabecalhos) => {
    const rpc = autenticar({ data: true, error: null })
    expect((await retirar(req(cabecalhos), contexto())).status).toBe(403)
    expect(rpc).not.toHaveBeenCalled()
  })

  it("id que não é UUID nem chega ao banco", async () => {
    const rpc = autenticar({ data: true, error: null })
    expect((await retirar(req(headers, "abc"), contexto("abc"))).status).toBe(404)
    expect(rpc).not.toHaveBeenCalled()
  })

  it("erro do banco é 503 sem vazar texto", async () => {
    autenticar({ data: null, error: { code: "XX000", message: "segredo do Postgres" } })
    const resposta = await retirar(req(), contexto())
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo")
  })

  it("sessão indisponível é 503", async () => {
    resolver.mockResolvedValue({ estado: "indisponivel" } as never)
    expect((await retirar(req(), contexto())).status).toBe(503)
  })

  it("preflight aceita só a origem permitida", () => {
    const pre = (origin: string) =>
      new NextRequest(`http://localhost:3000/api/app/negocios/${FICHA}/retirar`, {
        method: "OPTIONS",
        headers: { origin },
      })
    expect(opcoes(pre("http://localhost:3000")).status).toBe(204)
    expect(opcoes(pre("https://fora.example.invalid")).status).toBe(403)
  })
})
