import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// AVATAR-001: a porta de avatar do app. O teste troca sessão, storage e
// sanitização e prova que o dono vem da sessão, que a mídia é validada antes do
// upload e que nenhuma rota alcança a foto de outra pessoa.

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({ createServerClient: vi.fn() }))
vi.mock("web/lib/storage/sanitize-image", () => ({ sanitizeImage: vi.fn() }))

import { DELETE, GET, OPTIONS, POST } from "web/app/api/app/voce/avatar/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { AVATAR_SIGNED_URL_EXPIRY_SECONDS } from "web/lib/security/avatar-authz"
import { sanitizeImage } from "web/lib/storage/sanitize-image"
import { createServerClient } from "web/lib/supabase/server"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const criarServico = vi.mocked(createServerClient)
const limparImagem = vi.mocked(sanitizeImage)

const PESSOA = { id: "10000000-0000-4000-8000-000000000001", email: "dono@example.invalid" }
const OUTRO = "10000000-0000-4000-8000-000000000999"
const ORIGEM = "http://localhost:3000"
const URL_DA_ROTA = `${ORIGEM}/app/api/app/voce/avatar`

const mockList = vi.fn()
const mockSign = vi.fn()
const mockUpload = vi.fn()
const mockRemove = vi.fn()

function sessaoAutenticada() {
  return {
    estado: "autenticada",
    via: "cookie",
    usuario: PESSOA,
    cliente: {},
    cabecalhos: {},
  }
}

function semSessao() {
  resolver.mockResolvedValue({
    estado: "recusada",
    sessao: { estado: "recusada", motivo: "sem-credencial" },
  } as never)
}

function requisicao(
  metodo: string,
  opcoes: { cabecalho?: boolean; origem?: string; corpo?: FormData; json?: unknown } = {},
) {
  const headers: Record<string, string> = { origin: opcoes.origem ?? ORIGEM }
  if (opcoes.cabecalho !== false) headers["x-bivaque-app"] = "bivaque-spa"
  if (opcoes.json !== undefined) headers["content-type"] = "application/json"
  return new NextRequest(URL_DA_ROTA, {
    method: metodo,
    headers,
    ...(opcoes.corpo === undefined
      ? opcoes.json === undefined
        ? {}
        : { body: JSON.stringify(opcoes.json) }
      : { body: opcoes.corpo }),
  })
}

function formulario(tipo = "image/png", tamanho = 8) {
  const dados = new FormData()
  dados.append("avatar", new File([new Uint8Array(tamanho)], "foto.png", { type: tipo }))
  return dados
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("BIVAQUE_APP_ORIGINS", "")
  resolver.mockResolvedValue(sessaoAutenticada() as never)
  mockList.mockResolvedValue({ data: [], error: null })
  mockSign.mockResolvedValue({ data: { signedUrl: "https://assinado.local/avatar" }, error: null })
  mockUpload.mockResolvedValue({ error: null })
  mockRemove.mockResolvedValue({ error: null })
  limparImagem.mockResolvedValue(Buffer.from("limpo") as never)
  criarServico.mockReturnValue({
    storage: {
      from: () => ({
        list: mockList,
        createSignedUrl: mockSign,
        upload: mockUpload,
        remove: mockRemove,
      }),
    },
  } as never)
})

describe("GET /api/app/voce/avatar", () => {
  it("sem sessão responde 401 e não lista storage", async () => {
    semSessao()
    const resposta = await GET(requisicao("GET"))
    expect(resposta.status).toBe(401)
    expect(mockList).not.toHaveBeenCalled()
  })

  it("sem foto própria devolve temFoto false e url null", async () => {
    const resposta = await GET(requisicao("GET"))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ temFoto: false, url: null })
    expect(mockList).toHaveBeenCalledWith(PESSOA.id, { limit: 20 })
    expect(mockSign).not.toHaveBeenCalled()
  })

  it("com foto própria devolve URL assinada de curta duração", async () => {
    mockList.mockResolvedValue({ data: [{ name: "avatar" }], error: null })
    const resposta = await GET(requisicao("GET"))
    expect(await resposta.json()).toEqual({
      temFoto: true,
      url: "https://assinado.local/avatar",
    })
    expect(mockSign).toHaveBeenCalledWith(`${PESSOA.id}/avatar`, AVATAR_SIGNED_URL_EXPIRY_SECONDS)
  })

  it("a chave canônica vence extensão legada na leitura", async () => {
    mockList.mockResolvedValue({
      data: [{ name: "avatar.jpg" }, { name: "avatar" }],
      error: null,
    })
    await GET(requisicao("GET"))
    expect(mockSign).toHaveBeenCalledWith(`${PESSOA.id}/avatar`, AVATAR_SIGNED_URL_EXPIRY_SECONDS)
  })

  it("ainda lê foto legada quando não há chave canônica", async () => {
    mockList.mockResolvedValue({ data: [{ name: "avatar.png" }], error: null })
    await GET(requisicao("GET"))
    expect(mockSign).toHaveBeenCalledWith(
      `${PESSOA.id}/avatar.png`,
      AVATAR_SIGNED_URL_EXPIRY_SECONDS,
    )
  })

  it("ignora userId da URL: lê só a pasta da sessão", async () => {
    const resposta = await GET(
      new NextRequest(`${URL_DA_ROTA}?user_id=${OUTRO}`, { headers: { origin: ORIGEM } }),
    )
    expect(resposta.status).toBe(200)
    expect(mockList).toHaveBeenCalledWith(PESSOA.id, { limit: 20 })
    expect(mockList).not.toHaveBeenCalledWith(OUTRO, expect.anything())
  })

  it("falha na listagem ou na assinatura é 503", async () => {
    mockList.mockResolvedValue({ data: null, error: { message: "db offline" } })
    expect((await GET(requisicao("GET"))).status).toBe(503)
    mockList.mockResolvedValue({ data: [{ name: "avatar.png" }], error: null })
    mockSign.mockResolvedValue({ data: null, error: { message: "storage offline" } })
    expect((await GET(requisicao("GET"))).status).toBe(503)
  })
})

describe("POST /api/app/voce/avatar", () => {
  it("sem sessão responde 401 e não sanitiza", async () => {
    semSessao()
    const resposta = await POST(requisicao("POST", { corpo: formulario() }))
    expect(resposta.status).toBe(401)
    expect(limparImagem).not.toHaveBeenCalled()
  })

  it("escrita sem cabeçalho do app e origem recusada são 403", async () => {
    expect((await POST(requisicao("POST", { cabecalho: false, corpo: formulario() }))).status).toBe(
      403,
    )
    expect(
      (
        await POST(
          requisicao("POST", { origem: "https://evil.example.invalid", corpo: formulario() }),
        )
      ).status,
    ).toBe(403)
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it("corpo que não é multipart é 400", async () => {
    const resposta = await POST(requisicao("POST", { json: { avatar: "x" } }))
    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toEqual({ erro: "avatar-invalido" })
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it.each(["text/plain", "image/gif", ""])("tipo %s é recusado sem upload", async (tipo) => {
    const resposta = await POST(requisicao("POST", { corpo: formulario(tipo) }))
    expect(resposta.status).toBe(400)
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it("arquivo acima de 5 MB é recusado sem upload", async () => {
    const resposta = await POST(
      requisicao("POST", { corpo: formulario("image/png", 5 * 1024 * 1024 + 1) }),
    )
    expect(resposta.status).toBe(400)
    expect(limparImagem).not.toHaveBeenCalled()
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it("mídia que não sanitiza é 400, sem upload", async () => {
    limparImagem.mockRejectedValue(new Error("MIME mismatch"))
    const resposta = await POST(requisicao("POST", { corpo: formulario() }))
    expect(resposta.status).toBe(400)
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it("grava a chave canônica no prefixo da sessão com o buffer sanitizado", async () => {
    const corpo = formulario()
    corpo.append("user_id", OUTRO)
    const resposta = await POST(requisicao("POST", { corpo }))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ ok: true })
    expect(mockUpload).toHaveBeenCalledWith(
      `${PESSOA.id}/avatar`,
      Buffer.from("limpo"),
      expect.objectContaining({ contentType: "image/png", upsert: true }),
    )
    expect(mockUpload.mock.calls[0]?.[0]).not.toContain(OUTRO)
  })

  it("troca de formato remove a extensão antiga só depois de gravar a nova", async () => {
    mockList.mockResolvedValue({ data: [{ name: "avatar.jpg" }], error: null })
    const resposta = await POST(requisicao("POST", { corpo: formulario("image/png") }))
    expect(resposta.status).toBe(200)
    expect(mockUpload).toHaveBeenCalledWith(
      `${PESSOA.id}/avatar`,
      Buffer.from("limpo"),
      expect.objectContaining({ contentType: "image/png" }),
    )
    expect(mockRemove).toHaveBeenCalledWith([`${PESSOA.id}/avatar.jpg`])
    // Depois da troca, a leitura assina só a foto nova.
    mockList.mockResolvedValue({ data: [{ name: "avatar" }], error: null })
    await GET(requisicao("GET"))
    expect(mockSign).toHaveBeenCalledWith(`${PESSOA.id}/avatar`, AVATAR_SIGNED_URL_EXPIRY_SECONDS)
    expect(mockSign).not.toHaveBeenCalledWith(
      `${PESSOA.id}/avatar.jpg`,
      AVATAR_SIGNED_URL_EXPIRY_SECONDS,
    )
  })

  it("falha no upload preserva a foto anterior, sem remover nada", async () => {
    mockList.mockResolvedValue({ data: [{ name: "avatar.jpg" }], error: null })
    mockUpload.mockResolvedValue({ error: { message: "storage offline" } })
    const resposta = await POST(requisicao("POST", { corpo: formulario("image/png") }))
    expect(resposta.status).toBe(503)
    expect(mockRemove).not.toHaveBeenCalled()
  })

  it("corpo multipart acima do teto é 413 antes de ler o arquivo", async () => {
    const requisicaoGrande = new NextRequest(URL_DA_ROTA, {
      method: "POST",
      headers: {
        origin: ORIGEM,
        "x-bivaque-app": "bivaque-spa",
        "content-type": "multipart/form-data; boundary=x",
        "content-length": String(6 * 1024 * 1024),
      },
      body: "x".repeat(1024),
    })
    const resposta = await POST(requisicaoGrande)
    expect(resposta.status).toBe(413)
    expect(await resposta.json()).toEqual({ erro: "grande-demais" })
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it("falha de storage é 503", async () => {
    mockUpload.mockResolvedValue({ error: { message: "storage offline" } })
    const resposta = await POST(requisicao("POST", { corpo: formulario() }))
    expect(resposta.status).toBe(503)
  })
})

describe("DELETE /api/app/voce/avatar", () => {
  it("sem sessão responde 401 e não apaga", async () => {
    semSessao()
    const resposta = await DELETE(requisicao("DELETE"))
    expect(resposta.status).toBe(401)
    expect(mockRemove).not.toHaveBeenCalled()
  })

  it("escrita sem cabeçalho do app é 403", async () => {
    const resposta = await DELETE(requisicao("DELETE", { cabecalho: false }))
    expect(resposta.status).toBe(403)
    expect(mockRemove).not.toHaveBeenCalled()
  })

  it("sem foto responde ok de forma idempotente", async () => {
    const resposta = await DELETE(requisicao("DELETE"))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ ok: true })
    expect(mockRemove).not.toHaveBeenCalled()
  })

  it("remove a chave canônica e as legadas, só da própria sessão", async () => {
    mockList.mockResolvedValue({
      data: [{ name: "avatar" }, { name: "avatar.jpg" }, { name: "outro.txt" }],
      error: null,
    })
    const resposta = await DELETE(
      new NextRequest(`${URL_DA_ROTA}?user_id=${OUTRO}`, {
        method: "DELETE",
        headers: { origin: ORIGEM, "x-bivaque-app": "bivaque-spa" },
      }),
    )
    expect(resposta.status).toBe(200)
    expect(mockRemove).toHaveBeenCalledWith([`${PESSOA.id}/avatar`, `${PESSOA.id}/avatar.jpg`])
    expect(mockRemove.mock.calls[0]?.[0].join(",")).not.toContain(OUTRO)
    // Depois de remover, a leitura não encontra foto.
    mockList.mockResolvedValue({ data: [], error: null })
    expect(await (await GET(requisicao("GET"))).json()).toEqual({ temFoto: false, url: null })
  })

  it("falha na remoção é 503", async () => {
    mockList.mockResolvedValue({ data: [{ name: "avatar.jpg" }], error: null })
    mockRemove.mockResolvedValue({ error: { message: "storage offline" } })
    expect((await DELETE(requisicao("DELETE"))).status).toBe(503)
  })
})

describe("OPTIONS da rota", () => {
  it("responde preflight só para origem da lista", () => {
    const sim = OPTIONS(
      new NextRequest(URL_DA_ROTA, { method: "OPTIONS", headers: { origin: ORIGEM } }),
    )
    expect(sim.status).toBe(204)
    const nao = OPTIONS(
      new NextRequest(URL_DA_ROTA, {
        method: "OPTIONS",
        headers: { origin: "https://evil.example.invalid" },
      }),
    )
    expect(nao.status).toBe(403)
  })
})
