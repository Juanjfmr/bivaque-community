import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// As quatro rotas do meio do onboarding no app: aceite, verificação, CPF e
// provisionamento. O teste troca a sessão, o cliente de serviço e as funções de
// domínio, e prova as regras: CSRF da escrita, aceite antes do CPF, verificação
// antes do provisionamento, e o CPF nunca saindo do servidor.

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({ createServerClient: vi.fn() }))
vi.mock("web/lib/onboarding/verifyAndProvision", () => ({
  verifyEligibility: vi.fn(),
  provisionMember: vi.fn(),
}))

import { POST as ACEITAR } from "web/app/api/app/entry/consent/route"
import { POST as CONSULTAR_CPF } from "web/app/api/app/entry/cpf/route"
import { POST as PROVISIONAR } from "web/app/api/app/entry/provision/route"
import { GET as VERIFICACAO } from "web/app/api/app/entry/verification/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { provisionMember, verifyEligibility } from "web/lib/onboarding/verifyAndProvision"
import { createServerClient } from "web/lib/supabase/server"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const criarCliente = vi.mocked(createServerClient)
const verificarElegibilidade = vi.mocked(verifyEligibility)
const provisionar = vi.mocked(provisionMember)

const PESSOA = { id: "10000000-0000-4000-8000-000000000001", email: "pessoa@example.invalid" }
const ORIGEM = "http://localhost:3000"
const CABECALHO = { "x-bivaque-app": "bivaque-spa" }

const mockRpc = vi.fn()
// O cliente do usuário lê vínculo, nível e cidade sob RLS.
const mockRpcDoUsuario = vi.fn()
const mockVinculoDoUsuario = vi.fn()
const mockDeleteEq = vi.fn()
// O perfil é gravado pelo cliente da sessão, sob RLS.
const mockAtualizarPerfil = vi.fn()
const mockAtualizarPerfilEq = vi.fn()
const mockMaybeSingleLocalidade = vi.fn()
const mockMaybeSingleCidade = vi.fn()

function clienteDeServico() {
  return {
    rpc: mockRpc,
    from: (tabela: string) => {
      if (tabela === "entry_progress") {
        return { delete: () => ({ eq: mockDeleteEq }) }
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: mockMaybeSingleCidade,
            limit: () => ({ maybeSingle: mockMaybeSingleLocalidade }),
          }),
        }),
      }
    },
  }
}

function clienteDoUsuario() {
  return {
    rpc: mockRpcDoUsuario,
    from: (tabela: string) => ({
      update: (mudanca: unknown) => {
        mockAtualizarPerfil(tabela, mudanca)
        return { eq: mockAtualizarPerfilEq }
      },
      select: () => ({
        eq: () => ({
          limit: () => ({
            maybeSingle: () =>
              tabela === "locality_memberships"
                ? mockVinculoDoUsuario()
                : Promise.reject(new Error(`tabela inesperada: ${tabela}`)),
          }),
        }),
      }),
    }),
  }
}

function requerer(caminho: string, corpo?: unknown) {
  return new NextRequest(`${ORIGEM}/app/api/app/entry/${caminho}`, {
    method: corpo === undefined ? "GET" : "POST",
    headers: { origin: ORIGEM, ...CABECALHO, "content-type": "application/json" },
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
  })
}

function sessaoAutenticada() {
  return {
    estado: "autenticada",
    via: "cookie",
    usuario: PESSOA,
    cliente: clienteDoUsuario(),
    cabecalhos: {},
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("BIVAQUE_APP_ORIGINS", "")
  resolver.mockResolvedValue(sessaoAutenticada() as never)
  criarCliente.mockReturnValue(clienteDeServico() as never)
  mockRpc.mockImplementation(async (nome: string) => {
    if (nome === "has_accepted_consent") return { data: true, error: null }
    if (nome === "read_verification_status") {
      return {
        data: [{ status: "verified", checked_at: null, updated_at: null }],
        error: null,
      }
    }
    return { data: null, error: null }
  })
  mockRpcDoUsuario.mockImplementation(async (nome: string) => ({
    data:
      nome === "my_access_level" ? 2 : [{ status: "verified", checked_at: null, updated_at: null }],
    error: null,
  }))
  mockVinculoDoUsuario.mockResolvedValue({ data: { locality_id: "x" }, error: null })
  mockDeleteEq.mockResolvedValue({ error: null })
  mockAtualizarPerfilEq.mockResolvedValue({ error: null })
  mockMaybeSingleLocalidade.mockResolvedValue({ data: { locality_id: "x" }, error: null })
  mockMaybeSingleCidade.mockResolvedValue({
    data: { id: "00000000-0000-4000-8000-000000000001" },
    error: null,
  })
  verificarElegibilidade.mockResolvedValue({ outcome: { status: "verified" } } as never)
  provisionar.mockResolvedValue({ localityMember: true })
})

function semSessao() {
  resolver.mockResolvedValue({
    estado: "recusada",
    sessao: { estado: "recusada", motivo: "sem-credencial" },
  } as never)
}

function semCabecalho() {
  return new NextRequest(`${ORIGEM}/app/api/app/entry/consent`, {
    method: "POST",
    headers: { origin: ORIGEM },
  })
}

describe("POST /api/app/entry/consent", () => {
  it("sem sessão responde 401", async () => {
    semSessao()
    expect((await ACEITAR(requerer("consent"))).status).toBe(401)
  })

  it("escrita por cookie sem o cabeçalho do app é recusada", async () => {
    expect((await ACEITAR(semCabecalho())).status).toBe(403)
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it("grava o aceite do dono da sessão com as versões do contrato", async () => {
    const resposta = await ACEITAR(requerer("consent"))
    expect(resposta.status).toBe(200)
    const corpo = (await resposta.json()) as { aceito: boolean; consent_version: number }
    expect(corpo.aceito).toBe(true)
    expect(mockRpc).toHaveBeenCalledWith(
      "record_consent_acceptance",
      expect.objectContaining({ p_user_id: PESSOA.id }),
    )
  })

  it("falha do RPC vira 503", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "db offline" } })
    expect((await ACEITAR(requerer("consent"))).status).toBe(503)
  })
})

describe("GET /api/app/entry/verification", () => {
  function semCidadeComStatus(status: string) {
    mockVinculoDoUsuario.mockResolvedValue({ data: null, error: null })
    mockRpcDoUsuario.mockImplementation(async (nome: string) => ({
      data: nome === "my_access_level" ? 0 : [{ status }],
      error: null,
    }))
  }

  it.each([0, 1, 2])("retorna nível %i", async (nivel) => {
    mockRpcDoUsuario.mockImplementation(async (nome: string) => ({
      data: nome === "my_access_level" ? nivel : [],
      error: null,
    }))
    const resposta = await VERIFICACAO(requerer("verification"))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toMatchObject({ nivel })
  })

  it.each([null, 3, "2"])("recusa nível inválido %s", async (nivel) => {
    mockRpcDoUsuario.mockImplementation(async (nome: string) => ({
      data: nome === "my_access_level" ? nivel : [],
      error: null,
    }))
    expect((await VERIFICACAO(requerer("verification"))).status).toBe(503)
  })
  it("sem sessão responde 401", async () => {
    semSessao()
    expect((await VERIFICACAO(requerer("verification"))).status).toBe(401)
    expect(criarCliente).not.toHaveBeenCalled()
  })

  it.each([
    ["pending", "pending", "in_review"],
    ["rejected", "pending", "in_review"],
    ["rejected", "rejected", "needs_replacement"],
  ])(
    "devolve só a situação do documento quando o vínculo está %s",
    async (status, review, documento) => {
      semCidadeComStatus(status)
      mockRpc.mockResolvedValue({
        data: [
          {
            document_id: "id-interno",
            review_status: review,
            uploaded_at: "data-interna",
            storage_object_path: "pasta/arquivo.pdf",
            mime_type: "application/pdf",
          },
        ],
        error: null,
      })

      const resposta = await VERIFICACAO(
        new NextRequest(`${ORIGEM}/api/app/entry/verification?user_id=outra-conta`),
      )
      expect(resposta.status).toBe(200)
      expect(await resposta.json()).toEqual({
        autenticado: true,
        nivel: 0,
        status,
        checkedAt: null,
        updatedAt: null,
        membroDaCidade: false,
        documento,
      })
      expect(mockRpc).toHaveBeenCalledExactlyOnceWith("my_verification_document", {
        p_user_id: PESSOA.id,
      })
    },
  )

  it("dispensa o documento se o vínculo já foi verificado, mesmo sem cidade", async () => {
    semCidadeComStatus("verified")
    const resposta = await VERIFICACAO(requerer("verification"))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).not.toHaveProperty("documento")
    expect(criarCliente).not.toHaveBeenCalled()
  })

  it.each([
    ["sem documento", "verified", null, "none", 1],
    ["pendente", "verified", "pending", "in_review", 1],
    ["recusado", "verified", "rejected", "needs_replacement", 1],
    ["aprovado", "verified", "approved", "approved", 2],
  ] as const)(
    "com cidade devolve a situação verdadeira do documento (%s)",
    async (_caso, status, review, documento, nivel) => {
      mockVinculoDoUsuario.mockResolvedValue({ data: { locality_id: "x" }, error: null })
      mockRpcDoUsuario.mockImplementation(async (nome: string) => ({
        data: nome === "my_access_level" ? nivel : [{ status }],
        error: null,
      }))
      mockRpc.mockResolvedValue({
        data:
          review === null
            ? []
            : [
                {
                  document_id: "id-interno",
                  review_status: review,
                  uploaded_at: "data-interna",
                  storage_object_path: "pasta/arquivo.pdf",
                  mime_type: "application/pdf",
                },
              ],
        error: null,
      })

      const resposta = await VERIFICACAO(
        new NextRequest(`${ORIGEM}/api/app/entry/verification?user_id=outra-conta`),
      )
      expect(resposta.status).toBe(200)
      expect(await resposta.json()).toEqual({
        autenticado: true,
        nivel,
        status,
        checkedAt: null,
        updatedAt: null,
        membroDaCidade: true,
        documento,
      })
      expect(mockRpc).toHaveBeenCalledExactlyOnceWith("my_verification_document", {
        p_user_id: PESSOA.id,
      })
    },
  )

  it("com cidade e vínculo pendente também devolve documento em análise", async () => {
    mockVinculoDoUsuario.mockResolvedValue({ data: { locality_id: "x" }, error: null })
    mockRpcDoUsuario.mockImplementation(async (nome: string) => ({
      data: nome === "my_access_level" ? 0 : [{ status: "pending" }],
      error: null,
    }))
    mockRpc.mockResolvedValue({
      data: [{ document_id: "id", review_status: "pending", uploaded_at: "data" }],
      error: null,
    })
    const resposta = await VERIFICACAO(requerer("verification"))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toMatchObject({
      membroDaCidade: true,
      status: "pending",
      documento: "in_review",
    })
  })

  it.each(["erro de banco", "RPC ausente", "serviço indisponível"])(
    "mantém a sessão disponível se a leitura do documento falha (%s)",
    async (falha) => {
      semCidadeComStatus("rejected")
      if (falha === "serviço indisponível") {
        criarCliente.mockImplementationOnce(() => {
          throw new Error("sem serviço")
        })
      } else {
        mockRpc.mockResolvedValue({
          data: null,
          error: {
            code: falha === "RPC ausente" ? "PGRST202" : "XX000",
            message: "pasta/arquivo.pdf",
          },
        })
      }
      const resposta = await VERIFICACAO(requerer("verification"))
      expect(resposta.status).toBe(200)
      expect(await resposta.json()).toEqual({
        autenticado: true,
        nivel: 0,
        status: "rejected",
        checkedAt: null,
        updatedAt: null,
        membroDaCidade: false,
      })
    },
  )

  it("devolve o status cru e se a pessoa já é membro da cidade", async () => {
    const resposta = await VERIFICACAO(requerer("verification"))
    expect(await resposta.json()).toEqual({
      autenticado: true,
      nivel: 2,
      status: "verified",
      checkedAt: null,
      updatedAt: null,
      membroDaCidade: true,
      documento: "none",
    })
  })

  it("lê vínculo e cidade pelo cliente do usuário e o documento pelo id da sessão", async () => {
    await VERIFICACAO(new NextRequest(`${ORIGEM}/api/app/entry/verification?user_id=outra-conta`))
    expect(mockRpcDoUsuario).toHaveBeenCalledWith("my_verification_status")
    expect(mockVinculoDoUsuario).toHaveBeenCalledTimes(1)
    expect(mockRpc).toHaveBeenCalledExactlyOnceWith("my_verification_document", {
      p_user_id: PESSOA.id,
    })
  })

  it("sem resultado de verificação devolve status nulo", async () => {
    mockRpcDoUsuario.mockImplementation(async (nome: string) => ({
      data: nome === "my_access_level" ? 2 : [],
      error: null,
    }))
    mockVinculoDoUsuario.mockResolvedValue({ data: null, error: null })
    const corpo = (await (await VERIFICACAO(requerer("verification"))).json()) as {
      status: string | null
      membroDaCidade: boolean
    }
    expect(corpo.status).toBeNull()
    expect(corpo.membroDaCidade).toBe(false)
    expect(corpo).toHaveProperty("documento", "none")
  })

  it("falha de leitura vira 503", async () => {
    mockRpcDoUsuario.mockResolvedValue({ data: null, error: { message: "db offline" } })
    expect((await VERIFICACAO(requerer("verification"))).status).toBe(503)
  })

  it("servidor sem configuração responde 503, não 401 nem 500", async () => {
    resolver.mockResolvedValue({ estado: "indisponivel" } as never)
    const resposta = await VERIFICACAO(requerer("verification"))
    expect(resposta.status).toBe(503)
    expect(await resposta.json()).toEqual({ erro: "indisponivel" })
  })
})

describe("falta de variável de ambiente nas rotas de escrita", () => {
  it.each([
    ["consent", ACEITAR, undefined],
    ["cpf", CONSULTAR_CPF, { cpf: "52998224725" }],
    ["provision", PROVISIONAR, { ibge_code: "1302603", display_name: "Ana", moment: "resident" }],
  ] as const)("%s responde 503, não 500", async (caminho, rota, corpo) => {
    criarCliente.mockImplementation(() => {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required")
    })
    const resposta = await rota(requerer(caminho, corpo))
    expect(resposta.status).toBe(503)
    expect(await resposta.json()).toEqual({ erro: "indisponivel" })
  })
})

describe("POST /api/app/entry/cpf", () => {
  const CPF_VALIDO = "52998224725"

  it("exige aceite antes de consultar o CPF", async () => {
    mockRpc.mockImplementation(async () => ({ data: false, error: null }))
    const resposta = await CONSULTAR_CPF(requerer("cpf", { cpf: CPF_VALIDO }))
    expect(resposta.status).toBe(403)
    expect(await resposta.json()).toEqual({ erro: "aceite-pendente" })
    expect(verificarElegibilidade).not.toHaveBeenCalled()
  })

  it("CPF inválido é recusado antes de qualquer consulta", async () => {
    const resposta = await CONSULTAR_CPF(requerer("cpf", { cpf: "123" }))
    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toEqual({ erro: "cpf-invalido" })
    expect(verificarElegibilidade).not.toHaveBeenCalled()
  })

  it("consulta o Portal e devolve o resultado sem motivo técnico", async () => {
    verificarElegibilidade.mockResolvedValue({
      outcome: { status: "temporary_error", errorCode: "TRANSIENT", reason: "detalhe interno" },
    } as never)
    const resposta = await CONSULTAR_CPF(requerer("cpf", { cpf: CPF_VALIDO }))
    expect(resposta.status).toBe(200)
    const corpo = (await resposta.json()) as { outcome: Record<string, unknown> }
    expect(corpo.outcome["status"]).toBe("temporary_error")
    expect(corpo.outcome["reason"]).toBeUndefined()
    expect(verificarElegibilidade).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ userId: PESSOA.id, cpf: CPF_VALIDO }),
    )
  })

  it("falha da consulta vira 503", async () => {
    verificarElegibilidade.mockRejectedValue(new Error("portal fora"))
    expect((await CONSULTAR_CPF(requerer("cpf", { cpf: CPF_VALIDO }))).status).toBe(503)
  })
})

describe("POST /api/app/entry/provision", () => {
  const CORPO = {
    ibge_code: "1302603",
    display_name: "Ana Souza",
    moment: "resident",
  }

  it("sem verificação confirmada não provisiona", async () => {
    mockRpc.mockImplementation(async (nome: string) => {
      if (nome === "has_accepted_consent") return { data: true, error: null }
      return { data: [{ status: "pending" }], error: null }
    })
    const resposta = await PROVISIONAR(requerer("provision", CORPO))
    expect(resposta.status).toBe(403)
    expect(await resposta.json()).toEqual({ erro: "verificacao-pendente" })
    expect(provisionar).not.toHaveBeenCalled()
  })

  it("cidade fora do catálogo é 400, sem eco de banco", async () => {
    mockMaybeSingleCidade.mockResolvedValue({ data: null, error: null })
    const resposta = await PROVISIONAR(requerer("provision", CORPO))
    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toEqual({ erro: "cidade-desconhecida" })
    expect(provisionar).not.toHaveBeenCalled()
  })

  it("provisiona com o id da sessão; o rascunho sai no banco, não por esta rota", async () => {
    const resposta = await PROVISIONAR(requerer("provision", CORPO))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ localityMember: true })
    expect(provisionar).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userId: PESSOA.id,
        displayName: "Ana Souza",
        localityId: "00000000-0000-4000-8000-000000000001",
      }),
    )
    // O rascunho é apagado dentro de provision_member_entry, na mesma transação
    // (migration 20261104135131; prova em supabase/tests/entry-provision-atomic.sql).
    // A rota não faz uma segunda escrita que pudesse falhar por conta própria.
    expect(mockDeleteEq).not.toHaveBeenCalled()
  })

  it("grava o bairro só no próprio perfil, pela sessão e escondido das outras famílias", async () => {
    const resposta = await PROVISIONAR(
      requerer("provision", { ...CORPO, neighborhood: "  São   Lázaro " }),
    )
    expect(resposta.status).toBe(200)
    expect(mockAtualizarPerfil).toHaveBeenCalledExactlyOnceWith("profiles", {
      neighborhood: "São Lázaro",
      show_neighborhood: false,
    })
    expect(mockAtualizarPerfilEq).toHaveBeenCalledWith("user_id", PESSOA.id)
  })

  it("sem bairro, ou de mudança, não toca no perfil", async () => {
    await PROVISIONAR(requerer("provision", CORPO))
    const chegando = { moment: "arriving", arrival_date: "2999-01-01", neighborhood: "Centro" }
    const resposta = await PROVISIONAR(requerer("provision", { ...CORPO, ...chegando }))
    expect(resposta.status).toBe(200)
    expect(mockAtualizarPerfil).not.toHaveBeenCalled()
  })

  it.each(["69078-000", "529.982.247-25", "", "x".repeat(81), 7])(
    "bairro com CEP, CPF ou fora da forma é 400 e não provisiona (%s)",
    async (neighborhood) => {
      const resposta = await PROVISIONAR(requerer("provision", { ...CORPO, neighborhood }))
      expect(resposta.status).toBe(400)
      expect(provisionar).not.toHaveBeenCalled()
      expect(mockAtualizarPerfil).not.toHaveBeenCalled()
    },
  )

  it("falha ao gravar o bairro não segura a entrada", async () => {
    mockAtualizarPerfilEq.mockResolvedValue({ error: { code: "42501" } })
    const resposta = await PROVISIONAR(requerer("provision", { ...CORPO, neighborhood: "Centro" }))
    expect(resposta.status).toBe(200)
  })

  it("falha do provisionamento vira 503", async () => {
    provisionar.mockRejectedValue(new Error("transaction failed"))
    expect((await PROVISIONAR(requerer("provision", CORPO))).status).toBe(503)
  })
})
