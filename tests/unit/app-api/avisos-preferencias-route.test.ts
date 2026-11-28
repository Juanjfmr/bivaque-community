import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// AVATAR-001: o GET de preferências passa a expor `configurado` separado das
// preferências. O teste troca sessão e leitura e prova que a existência da linha
// é o que conta, nunca os padrões devolvidos quando não há registro.

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/notifications/preferencias-do-app", () => ({
  lerPreferencias: vi.fn(),
  preferenciasConfiguradas: vi.fn(),
  salvarPreferencias: vi.fn(),
  validarAtualizacao: vi.fn(),
}))

import { GET } from "web/app/api/app/avisos/preferencias/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import {
  lerPreferencias,
  preferenciasConfiguradas,
} from "web/lib/notifications/preferencias-do-app"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const ler = vi.mocked(lerPreferencias)
const configuradas = vi.mocked(preferenciasConfiguradas)

const PESSOA = { id: "10000000-0000-4000-8000-000000000001", email: "pessoa@example.invalid" }
const ORIGEM = "http://localhost:3000"
const URL_DA_ROTA = `${ORIGEM}/app/api/app/avisos/preferencias`
const PREFERENCIAS = {
  comments: true,
  events: true,
  productNews: false,
  indications: true,
  messages: true,
  resumoCidade: "off",
  channels: [],
}

function requisicao() {
  return new NextRequest(URL_DA_ROTA, { headers: { origin: ORIGEM } })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("BIVAQUE_APP_ORIGINS", "")
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: PESSOA,
    cliente: {},
    cabecalhos: {},
  } as never)
  ler.mockResolvedValue(PREFERENCIAS as never)
  configuradas.mockResolvedValue(true)
})

describe("GET /api/app/avisos/preferencias", () => {
  it("sem sessão responde 401 e não lê preferências", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    const resposta = await GET(requisicao())
    expect(resposta.status).toBe(401)
    expect(ler).not.toHaveBeenCalled()
    expect(configuradas).not.toHaveBeenCalled()
  })

  it("com linha gravada devolve configurado true ao lado das preferências", async () => {
    const resposta = await GET(requisicao())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ preferencias: PREFERENCIAS, configurado: true })
    expect(configuradas).toHaveBeenCalledWith({}, PESSOA.id)
  })

  it("sem linha devolve os padrões, mas configurado false", async () => {
    configuradas.mockResolvedValue(false)
    const resposta = await GET(requisicao())
    expect(await resposta.json()).toEqual({ preferencias: PREFERENCIAS, configurado: false })
  })

  it("falha na leitura das preferências é 503", async () => {
    ler.mockRejectedValue(new Error("db offline"))
    const resposta = await GET(requisicao())
    expect(resposta.status).toBe(503)
    expect(await resposta.json()).toEqual({ erro: "leitura-indisponivel" })
  })

  it("falha ao verificar a configuração é 503, nunca escolha presumida", async () => {
    configuradas.mockRejectedValue(new Error("db offline"))
    const resposta = await GET(requisicao())
    expect(resposta.status).toBe(503)
    expect(await resposta.json()).toEqual({ erro: "leitura-indisponivel" })
  })
})
