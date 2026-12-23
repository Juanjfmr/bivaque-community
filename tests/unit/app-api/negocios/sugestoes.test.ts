import { beforeEach, describe, expect, it, vi } from "vitest"
import { GET, POST } from "web/app/api/app/negocios/sugestoes/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const mock = vi.hoisted(() => ({
  rpc: vi.fn(),
  storage: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  sanitize: vi.fn(),
  esperar: vi.fn(),
}))
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => ({ storage: { from: mock.storage } }),
}))
vi.mock("web/lib/storage/sanitize-image", () => ({ sanitizeImage: mock.sanitize }))
vi.mock("node:timers/promises", () => ({ setTimeout: mock.esperar }))

const cidade = "10000000-0000-4000-8000-000000000001"
const id = "10000000-0000-4000-8000-000000000002"
const caminho = "http://localhost:3000/api/app/negocios/sugestoes"
const telefone = "0800 000 0001"
const canonico = "+558000000001"
const porta = { origin: "http://localhost:3200", "x-bivaque-app": "bivaque-spa" }

function post({ comFoto = false, headers = porta, numero = telefone, bairro = "Centro" } = {}) {
  const body = new FormData()
  body.set("cidadeId", cidade)
  body.set("nome", "  Padaria de teste ")
  body.set("categoria", "alimentacao")
  body.set("bairro", bairro)
  body.set("telefone", numero)
  if (comFoto) body.set("foto", new File(["imagem sintética"], "teste.png", { type: "image/png" }))
  return new Request(caminho, { method: "POST", headers, body })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id, email: null, appMetadata: {} },
    cliente: { rpc: mock.rpc },
  } as never)
  mock.storage.mockReturnValue({ upload: mock.upload, remove: mock.remove })
  mock.upload.mockResolvedValue({ error: null })
  mock.remove.mockResolvedValue({ error: null })
  mock.sanitize.mockResolvedValue(Buffer.from("sanitizada"))
})

describe("sugestões de negócios no app", () => {
  it("recusa envio e leitura sem sessão antes de acessar o banco", async () => {
    vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
      estado: "recusada",
      sessao: { motivo: "sem-sessao" },
    } as never)
    expect((await POST(post())).status).toBe(401)
    expect((await GET(new Request(caminho))).status).toBe(401)
    expect(mock.rpc).not.toHaveBeenCalled()
    expect(mock.storage).not.toHaveBeenCalled()
  })

  it("recusa escrita por cookie sem cabeçalho ou com Origin inválida", async () => {
    expect((await POST(post({ headers: { ...porta, "x-bivaque-app": "" } }))).status).toBe(403)
    expect(
      (await POST(post({ headers: { ...porta, origin: "https://example.invalid" } }))).status,
    ).toBe(403)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("devolve o recibo da RPC com piso de resposta e sem campos privados", async () => {
    mock.rpc.mockResolvedValueOnce({ data: id, error: null })
    const resposta = await POST(post())
    expect(resposta.status).toBe(202)
    expect(resposta.headers.get("cache-control")).toBe("no-store")
    expect(await resposta.json()).toEqual({ id, situacao: "recebida" })
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rpc).toHaveBeenCalledWith("submit_provider_suggestion", {
      p_locality_id: cidade,
      p_display_name: "Padaria de teste",
      p_category: "alimentacao",
      p_neighborhood: "Centro",
      p_phone: canonico,
    })
    expect(mock.esperar).toHaveBeenCalledTimes(1)
    expect(mock.storage).not.toHaveBeenCalled()
  })

  it("recusa bairro fora de 2 a 60 dizendo o campo antes da RPC", async () => {
    for (const bairro of ["A", "B".repeat(61)]) {
      const resposta = await POST(post({ bairro }))
      expect(resposta.status).toBe(400)
      expect(await resposta.json()).toEqual({
        erro: "dados-invalidos",
        campo: "bairro",
        mensagem: "Informe o bairro, com 2 a 60 caracteres.",
      })
    }
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it.each(["outra cidade", "só leitura", "suspensa"])(
    "mapeia a recusa do banco para conta %s",
    async () => {
      mock.rpc.mockResolvedValue({ error: { code: "42501", message: "suggestion write denied" } })
      const resposta = await POST(post())
      expect(resposta.status).toBe(403)
      expect(await resposta.json()).toEqual({ erro: "recusado" })
    },
  )

  it("mapeia limite e falha de infraestrutura sem mensagem do banco", async () => {
    mock.rpc.mockResolvedValueOnce({ error: { code: "54000", message: telefone } })
    const limite = await POST(post())
    expect(limite.status).toBe(429)
    expect(await limite.json()).toEqual({ erro: "limite" })
    mock.rpc.mockRejectedValueOnce(new Error(telefone))
    const falha = await POST(post())
    expect(falha.status).toBe(503)
    expect(await falha.json()).toEqual({ erro: "indisponivel" })
  })

  it("valida telefone e rejeita cursor malformado antes de chamar RPC", async () => {
    expect((await POST(post({ numero: "inválido" }))).status).toBe(400)
    expect((await GET(new Request(`${caminho}?depois=inválido`))).status).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("exige nível dois antes de sanitizar ou guardar foto", async () => {
    mock.rpc.mockResolvedValue({ error: { code: "42501", message: "level_two_required" } })
    const resposta = await POST(post({ comFoto: true }))
    expect(resposta.status).toBe(403)
    expect(await resposta.json()).toMatchObject({ erro: "nivel-dois-necessario" })
    expect(mock.sanitize).not.toHaveBeenCalled()
    expect(mock.storage).not.toHaveBeenCalled()
  })

  it("confere a cota antes do upload e devolve 429 sem guardar a foto", async () => {
    mock.rpc.mockResolvedValueOnce({ error: { code: "54000", message: "suggestion limit" } })
    const resposta = await POST(post({ comFoto: true }))
    expect(resposta.status).toBe(429)
    expect(await resposta.json()).toEqual({ erro: "limite" })
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rpc).toHaveBeenCalledWith("check_provider_suggestion_submission", {
      p_locality_id: cidade,
      p_has_photo: true,
    })
    expect(mock.storage).not.toHaveBeenCalled()
    expect(mock.upload).not.toHaveBeenCalled()
  })

  it.each([
    ["54000", "suggestion limit", 429, "limite"],
    ["42501", "suggestion write denied", 403, "recusado"],
    ["22023", "invalid photo", 400, "dados-invalidos"],
  ])("apaga a foto enviada quando o envio falha com %s", async (code, message, status, erro) => {
    mock.rpc
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { code, message } })
    const resposta = await POST(post({ comFoto: true }))
    expect(resposta.status).toBe(status)
    expect(await resposta.json()).toEqual({ erro })
    const chave = mock.upload.mock.calls[0]?.[0]
    expect(mock.remove).toHaveBeenCalledWith([chave])
  })

  it("não apaga a foto quando o envio falha de forma ambígua", async () => {
    mock.rpc
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { code: "08006", message: "conexão perdida" } })
    const resposta = await POST(post({ comFoto: true }))
    expect(resposta.status).toBe(503)
    expect(await resposta.json()).toEqual({ erro: "indisponivel" })
    expect(mock.remove).not.toHaveBeenCalled()
  })

  it("não apaga a foto quando o envio lança erro", async () => {
    mock.rpc.mockResolvedValueOnce({ error: null }).mockRejectedValueOnce(new Error(telefone))
    const resposta = await POST(post({ comFoto: true }))
    expect(resposta.status).toBe(503)
    expect(await resposta.json()).toEqual({ erro: "indisponivel" })
    expect(mock.remove).not.toHaveBeenCalled()
  })

  it("envia só a imagem sanitizada ao bucket privado", async () => {
    mock.rpc.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ data: id, error: null })
    const resposta = await POST(post({ comFoto: true }))
    expect(resposta.status).toBe(202)
    expect(mock.storage).toHaveBeenCalledWith("provider-suggestion-photos")
    expect(mock.sanitize).toHaveBeenCalledWith(expect.any(File), 3 * 1024 * 1024)
    const chave = mock.upload.mock.calls[0]?.[0]
    expect(mock.upload).toHaveBeenCalledWith(chave, Buffer.from("sanitizada"), {
      cacheControl: "0",
      contentType: "image/png",
      metadata: { suggestionBinding: expect.stringMatching(/^[0-9a-f]{64}$/) },
      upsert: false,
    })
    expect(mock.rpc).toHaveBeenLastCalledWith(
      "submit_provider_suggestion",
      expect.objectContaining({ p_photo_id: chave }),
    )
  })

  it("recusa foto inválida sem upload ou registro", async () => {
    mock.rpc.mockResolvedValueOnce({ error: null })
    mock.sanitize.mockRejectedValueOnce(new Error("arquivo inválido"))
    const resposta = await POST(post({ comFoto: true }))
    expect(resposta.status).toBe(400)
    expect(mock.upload).not.toHaveBeenCalled()
    expect(mock.rpc).toHaveBeenCalledTimes(1)
  })

  it("pagina o andamento próprio e remove campos privados da resposta", async () => {
    const linha = {
      id,
      display_name: "Padaria",
      category: "alimentacao",
      neighborhood: "Centro",
      created_at: "2026-12-23T00:00:00Z",
      reviewed: true,
      phone: telefone,
      author_user_id: cidade,
      photo_path: "privada",
      blocked: true,
    }
    mock.rpc.mockResolvedValue({ error: null, data: Array.from({ length: 26 }, () => linha) })
    const resposta = await GET(new Request(`${caminho}?depois=${id}`))
    expect(resposta.status).toBe(200)
    const corpo = await resposta.json()
    expect(corpo.sugestoes).toHaveLength(25)
    expect(corpo.sugestoes[0]).toEqual({
      id,
      nome: "Padaria",
      categoria: "alimentacao",
      bairro: "Centro",
      criadaEm: linha.created_at,
      situacao: "analisada",
    })
    expect(corpo.proximo).toBe(id)
    expect(mock.rpc).toHaveBeenCalledWith("read_my_provider_suggestions", { p_after: id })
  })
})
