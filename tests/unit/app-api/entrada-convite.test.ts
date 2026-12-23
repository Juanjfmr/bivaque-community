import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Aceite do convite familiar pelo app (RUN-002). A rota não cria conta: a
// sessão já nasceu no código de e-mail, o e-mail vem dela, e o banco confere o
// convite contra esse e-mail na mesma transação. O teste troca a sessão, o
// cliente de serviço e as funções de convite, e prova as recusas e o caminho
// feliz sem tocar em banco de verdade.

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({ createServerClient: vi.fn() }))
vi.mock("web/lib/convite/provision", () => ({
  previewFamilyInviteCode: vi.fn(),
  acceptFamilyInviteCode: vi.fn(),
}))

import { POST } from "web/app/api/app/entry/invite/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { acceptFamilyInviteCode, previewFamilyInviteCode } from "web/lib/convite/provision"
import { log } from "web/lib/logger"
import { createServerClient } from "web/lib/supabase/server"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const criarCliente = vi.mocked(createServerClient)
const prever = vi.mocked(previewFamilyInviteCode)
const aceitar = vi.mocked(acceptFamilyInviteCode)

const PESSOA = {
  id: "10000000-0000-4000-8000-000000000001",
  email: "pessoa@example.invalid",
  appMetadata: {},
}
const ORIGEM = "http://localhost:3000"
const URL_DA_ROTA = `${ORIGEM}/app/api/app/entry/invite`
const CABECALHO = "bivaque-spa"

const consultarConsentimento = vi.fn()
const registrarMarcador = vi.fn()
const servico = {
  from: (tabela: string) => {
    if (tabela !== "entry_progress") throw new Error(`tabela inesperada: ${tabela}`)
    return { upsert: registrarMarcador }
  },
  rpc: consultarConsentimento,
}

function sessaoAutenticada() {
  return {
    estado: "autenticada",
    via: "cookie",
    usuario: PESSOA,
    cliente: {},
    cabecalhos: {},
  }
}

function requisicao(opcoes: { origem?: string; cabecalho?: string; corpo?: unknown } = {}) {
  const headers: Record<string, string> = {
    origin: opcoes.origem ?? ORIGEM,
    "content-type": "application/json",
  }
  if (opcoes.cabecalho !== undefined) headers["x-bivaque-app"] = opcoes.cabecalho
  return new NextRequest(URL_DA_ROTA, {
    method: "POST",
    headers,
    body: JSON.stringify(opcoes.corpo ?? { codigo: "ABCD-EFGH", nome: "Ana Souza" }),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("BIVAQUE_APP_ORIGINS", "")
  consultarConsentimento.mockResolvedValue({ data: true, error: null })
  registrarMarcador.mockResolvedValue({ error: null })
  criarCliente.mockReturnValue(servico as never)
  resolver.mockResolvedValue(sessaoAutenticada() as never)
  // O estado real depois de um aceite: o preview — que só casa convite
  // `pending` — responde `unavailable`. A rota não pode depender dele.
  prever.mockResolvedValue({ status: "unavailable" })
  aceitar.mockResolvedValue({
    status: "ok",
    linkId: "50000000-0000-4000-8000-000000000001",
    localityMember: true,
  })
})

afterEach(() => vi.unstubAllEnvs())

describe("POST /api/app/entry/invite", () => {
  it("sem sessão responde 401 e não lê o corpo", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)

    const resposta = await POST(requisicao({ cabecalho: CABECALHO }))

    expect(resposta.status).toBe(401)
    expect(await resposta.json()).toEqual({ autenticado: false, motivo: "sem-credencial" })
    expect(prever).not.toHaveBeenCalled()
  })

  it("sem o segredo do limitador responde 503, não 500", async () => {
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("BIVAQUE_LIMITER_PEPPER", "")

    const resposta = await POST(requisicao({ cabecalho: CABECALHO }))

    expect(resposta.status).toBe(503)
    expect(await resposta.json()).toEqual({ erro: "indisponivel" })
    expect(consultarConsentimento).not.toHaveBeenCalled()
    expect(prever).not.toHaveBeenCalled()
  })

  it("recusa origem fora da lista", async () => {
    const resposta = await POST(requisicao({ origem: "https://mal.example", cabecalho: CABECALHO }))

    expect(resposta.status).toBe(403)
    expect(await resposta.json()).toEqual({ erro: "origem-recusada" })
    expect(prever).not.toHaveBeenCalled()
  })

  it("recusa sem o cabeçalho do app", async () => {
    const resposta = await POST(requisicao({ cabecalho: undefined }))

    expect(resposta.status).toBe(403)
    expect(await resposta.json()).toEqual({ erro: "cabecalho-ausente" })
  })

  it("recusa código fora do formato antes de consultar o banco", async () => {
    const resposta = await POST(
      requisicao({ cabecalho: CABECALHO, corpo: { codigo: "ABC", nome: "Ana Souza" } }),
    )

    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toEqual({ erro: "convite-invalido" })
    expect(prever).not.toHaveBeenCalled()
  })

  it("recusa nome vazio ou de uma letra", async () => {
    const resposta = await POST(
      requisicao({ cabecalho: CABECALHO, corpo: { codigo: "ABCD-EFGH", nome: " A " } }),
    )

    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toEqual({ erro: "nome-invalido" })
  })

  it("recusa nome com CPF ou CEP", async () => {
    for (const nome of ["Ana 529.982.247-25", "Ana 69050-000"]) {
      const resposta = await POST(
        requisicao({ cabecalho: CABECALHO, corpo: { codigo: "ABCD-EFGH", nome } }),
      )
      expect(resposta.status).toBe(400)
      expect(await resposta.json()).toEqual({ erro: "nome-invalido" })
    }
    expect(aceitar).not.toHaveBeenCalled()
  })

  it("exige o aceite dos textos antes de criar o vínculo", async () => {
    consultarConsentimento.mockResolvedValue({ data: false, error: null })

    const resposta = await POST(requisicao({ cabecalho: CABECALHO }))

    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toEqual({ erro: "consentimento-pendente" })
    expect(prever).not.toHaveBeenCalled()
  })

  it("responde 429 quando o banco limita as tentativas", async () => {
    aceitar.mockResolvedValue({ status: "rate_limited" })

    const resposta = await POST(requisicao({ cabecalho: CABECALHO }))

    expect(resposta.status).toBe(429)
    expect(await resposta.json()).toEqual({ erro: "convite-limite" })
    expect(registrarMarcador).not.toHaveBeenCalled()
  })

  it("responde a mesma mensagem para código vencido, usado ou de outro e-mail", async () => {
    // Código já aceito por OUTRA pessoa: o banco responde `unavailable` e a
    // rota devolve a resposta genérica de hoje — nada distingue este caso de
    // código inexistente, vencido ou revogado.
    aceitar.mockResolvedValue({ status: "unavailable" })

    const resposta = await POST(requisicao({ cabecalho: CABECALHO }))

    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toEqual({ erro: "convite-invalido" })
    expect(prever).not.toHaveBeenCalled()
    expect(registrarMarcador).not.toHaveBeenCalled()
  })

  it("aceita com o e-mail da sessão, o nome normalizado e os hashes do banco", async () => {
    const resposta = await POST(
      requisicao({
        cabecalho: CABECALHO,
        corpo: { codigo: "abcd efgh", nome: "  Ana   Souza  " },
      }),
    )

    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ localityMember: true })
    expect(prever).not.toHaveBeenCalled()
    expect(aceitar).toHaveBeenCalledWith(servico, {
      codeHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      displayName: "Ana Souza",
      originDigest: expect.stringMatching(/^[0-9a-f]{64}$/),
      userId: PESSOA.id,
    })
    expect(consultarConsentimento).toHaveBeenCalledWith("has_accepted_consent", {
      p_user_id: PESSOA.id,
      p_consent_version: 3,
      p_code_of_conduct_version: 3,
    })
    expect(registrarMarcador).toHaveBeenCalledWith(
      { user_id: PESSOA.id, versao: 2, etapa: "interesses", estado: {} },
      { onConflict: "user_id" },
    )
  })

  it("fecha com 503 sem vazar o erro quando não grava o marcador", async () => {
    const erro = new Error("falha para pessoa@example.invalid")
    registrarMarcador.mockResolvedValue({ error: erro })
    const logErro = vi.spyOn(log, "error")

    const resposta = await POST(requisicao({ cabecalho: CABECALHO }))
    const corpo = await resposta.json()

    expect(resposta.status).toBe(503)
    expect(corpo).toEqual({ erro: "gravacao-indisponivel" })
    expect(JSON.stringify(corpo)).not.toContain(erro.message)
    expect(logErro).toHaveBeenCalledWith("entry invite: draft marker write failed")
  })

  it("a segunda chamada da mesma sessão conclui depois do 503, sem preview", async () => {
    // A sequência real: o aceite consumiu o convite; a gravação do marcador
    // falhou. Na nova tentativa o convite já está `accepted`, então o preview
    // responderia `unavailable` — e, se fosse chamado, gravaria mais uma
    // tentativa no limite e a rota devolveria 400. O aceite retoma o vínculo da
    // mesma pessoa sem consumir o limite, e o marcador é regravado.
    registrarMarcador
      .mockResolvedValueOnce({ error: new Error("falha temporária") })
      .mockResolvedValueOnce({ error: null })

    const primeira = await POST(requisicao({ cabecalho: CABECALHO }))
    const segunda = await POST(requisicao({ cabecalho: CABECALHO }))

    expect(primeira.status).toBe(503)
    expect(segunda.status).toBe(200)
    expect(await segunda.json()).toEqual({ localityMember: true })
    expect(prever).not.toHaveBeenCalled()
    expect(registrarMarcador).toHaveBeenCalledTimes(2)
  })

  it("a retomada que falha de novo no marcador responde 503 outra vez", async () => {
    registrarMarcador
      .mockResolvedValueOnce({ error: new Error("falha temporária") })
      .mockResolvedValueOnce({ error: new Error("falha temporária") })

    const primeira = await POST(requisicao({ cabecalho: CABECALHO }))
    const segunda = await POST(requisicao({ cabecalho: CABECALHO }))

    expect(primeira.status).toBe(503)
    expect(segunda.status).toBe(503)
    expect(await segunda.json()).toEqual({ erro: "gravacao-indisponivel" })
    expect(prever).not.toHaveBeenCalled()
  })

  it("traduz 42501 de convite de titular indisponível para convite inválido", async () => {
    const erro = new Error("account cannot write content") as Error & { code: string }
    erro.code = "42501"
    aceitar.mockRejectedValue(erro)

    const resposta = await POST(requisicao({ cabecalho: CABECALHO }))

    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toEqual({ erro: "convite-invalido" })
  })

  it("traduz o erro de nome do banco sem vazar detalhe", async () => {
    const erro = new Error("nome inválido") as Error & { code: string }
    erro.code = "22023"
    aceitar.mockRejectedValue(erro)

    const resposta = await POST(requisicao({ cabecalho: CABECALHO }))

    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toEqual({ erro: "nome-invalido" })
  })

  it("responde 503 quando a infraestrutura falha", async () => {
    aceitar.mockRejectedValue(new Error("connection reset"))

    const resposta = await POST(requisicao({ cabecalho: CABECALHO }))

    expect(resposta.status).toBe(503)
    expect(await resposta.json()).toEqual({ erro: "convite-indisponivel" })
  })
})
