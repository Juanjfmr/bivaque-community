import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { POST as denunciar } from "web/app/api/app/negocios/[id]/indicacoes/[indicacaoId]/denuncia/route"
import { DELETE, GET, PATCH, POST } from "web/app/api/app/negocios/[id]/indicacoes/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => {
    throw new Error("As indicações usam o cliente da sessão")
  },
}))

const id = "10000000-0000-4000-8000-000000000001"
const indicacaoId = "10000000-0000-4000-8000-000000000002"
const rpc = vi.fn()
const contexto = { params: Promise.resolve({ id }) }
const contextoDaNota = { params: Promise.resolve({ id, indicacaoId }) }
const linha = { id: indicacaoId, nota: "Bom serviço", bairro: null, dia: "2026-12-23" }
const propria = { ...linha, mostrarBairro: false, notaOcultada: false }
const headers = {
  origin: "http://localhost:3200",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}

function req(method = "GET", body?: unknown, busca = "", cabecalhos: HeadersInit = headers) {
  return new NextRequest(`http://localhost:3000/api/app/negocios/${id}/indicacoes${busca}`, {
    method,
    headers: cabecalhos,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

function autenticar(via: "cookie" | "bearer" = "cookie") {
  vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
    estado: "autenticada",
    via,
    cliente: { rpc },
  } as never)
}

beforeEach(() => {
  rpc.mockReset()
  autenticar()
})

describe("Indicações na ficha", () => {
  it("pagina e devolve somente a projeção pública e a indicação própria", async () => {
    const privado = {
      author_user_id: "pessoa",
      family_id: "familia",
      created_at: "hora",
      forca: "forca",
      om: "om",
    }
    const pagina = {
      total: 2,
      situacao: "minha",
      podeEditar: true,
      podeIndicar: false,
      podeEscreverNota: true,
      minhaIndicacao: propria,
      indicacoes: [linha],
      proximo: indicacaoId,
    }
    rpc.mockResolvedValue({
      data: {
        ...pagina,
        ...privado,
        minhaIndicacao: { ...propria, ...privado },
        indicacoes: [{ ...linha, ...privado, mostrarBairro: true }],
      },
      error: null,
    })
    const resposta = await GET(req("GET", undefined, `?depois=${indicacaoId}`), contexto)
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual(pagina)
    expect(rpc).toHaveBeenCalledWith("read_provider_referrals", {
      p_provider_id: id,
      p_after: indicacaoId,
    })
  })

  it("recusa sessão e cursor inválido antes de chamar o banco", async () => {
    vi.mocked(resolverSessaoDaRequisicao).mockResolvedValueOnce({
      estado: "recusada",
      sessao: { motivo: "sem-sessao" },
    } as never)
    expect((await GET(req(), contexto)).status).toBe(401)
    expect((await GET(req("GET", undefined, "?depois=invalido"), contexto)).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it("preserva a permissão de indicar sem nota depois da moderação", async () => {
    rpc.mockResolvedValue({
      data: {
        total: 0,
        situacao: "nenhuma",
        podeIndicar: true,
        podeEditar: false,
        podeEscreverNota: false,
        minhaIndicacao: null,
        indicacoes: [],
        proximo: null,
      },
      error: null,
    })
    const resposta = await GET(req(), contexto)
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toMatchObject({
      podeIndicar: true,
      podeEscreverNota: false,
    })
  })

  it.each([
    ["P0002", 404, "negocio-nao-encontrado"],
    ["PGRST202", 503, "leitura-indisponivel"],
  ])("propaga leitura fechada (%s)", async (code, status, erro) => {
    rpc.mockResolvedValue({ data: null, error: { code, message: "interno" } })
    const resposta = await GET(req(), contexto)
    expect(resposta.status).toBe(status)
    expect(await resposta.json()).toEqual({ erro })
  })

  it("POST usa valores padrão e ignora identidade e cidade do corpo", async () => {
    rpc.mockResolvedValue({ data: propria, error: null })
    const resposta = await POST(req("POST", { autor: id, cidade: id }), contexto)
    expect(resposta.status).toBe(201)
    expect(await resposta.json()).toEqual({ indicacao: propria })
    expect(rpc).toHaveBeenCalledWith("add_provider_referral", {
      p_provider_id: id,
      p_body: null,
      p_show_neighborhood: false,
    })
  })

  it("PATCH substitui nota e preferência usando o mesmo limite Unicode do banco", async () => {
    const nota = "😊".repeat(280)
    rpc.mockResolvedValue({ data: { ...propria, nota, mostrarBairro: true }, error: null })
    expect(
      (await PATCH(req("PATCH", { nota: ` ${nota} `, mostrarBairro: true }), contexto)).status,
    ).toBe(200)
    expect(rpc).toHaveBeenCalledWith("edit_provider_referral", {
      p_provider_id: id,
      p_body: nota,
      p_show_neighborhood: true,
    })
  })

  it("DELETE retira a indicação própria e trata ausência", async () => {
    rpc
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: false, error: null })
    expect(await (await DELETE(req("DELETE"), contexto)).json()).toEqual({ retirada: true })
    expect((await DELETE(req("DELETE"), contexto)).status).toBe(404)
    expect(rpc).toHaveBeenCalledWith("withdraw_provider_referral", { p_provider_id: id })
  })

  it("recusa escrita por cookie sem Origin permitido e cabeçalho do app", async () => {
    const corpo = { nota: "Serviço" }
    expect(
      (
        await POST(
          req("POST", corpo, "", { ...headers, origin: "https://example.invalid" }),
          contexto,
        )
      ).status,
    ).toBe(403)
    expect((await POST(req("POST", corpo, "", { origin: headers.origin }), contexto)).status).toBe(
      403,
    )
    expect(rpc).not.toHaveBeenCalled()
  })

  it("aceita bearer sem Origin e recusa payload inválido", async () => {
    autenticar("bearer")
    const nativo = { "content-type": "application/json" }
    expect((await POST(req("POST", { nota: "ç".repeat(281) }, "", nativo), contexto)).status).toBe(
      400,
    )
    expect((await POST(req("POST", { mostrarBairro: "sim" }, "", nativo), contexto)).status).toBe(
      400,
    )
    expect((await PATCH(req("PATCH", { nota: null }, "", nativo), contexto)).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockResolvedValue({ data: propria, error: null })
    expect((await POST(req("POST", {}, "", nativo), contexto)).status).toBe(201)
  })

  it.each([
    ["23505", 409, "familia-ja-indicou"],
    ["P4101", 409, "indicacao-removida"],
    ["55000", 409, "nota-ocultada"],
    ["42501", 403, "recusado"],
    ["54000", 429, "limite"],
    ["23514", 400, "dados-invalidos"],
    ["XX000", 503, "escrita-indisponivel"],
  ])("traduz a falha de escrita %s", async (code, status, erro) => {
    rpc.mockResolvedValue({ data: null, error: { code, message: "interno" } })
    const resposta = await POST(req("POST", {}), contexto)
    expect(resposta.status).toBe(status)
    expect(await resposta.json()).toEqual({ erro })
  })

  it("envia a denúncia da nota na ficha e devolve só o ID da denúncia", async () => {
    rpc.mockResolvedValue({ data: "id-da-denuncia", error: null })
    const resposta = await denunciar(
      req("POST", { motivo: " Conteúdo impróprio " }),
      contextoDaNota,
    )
    expect(resposta.status).toBe(201)
    expect(await resposta.json()).toEqual({ denuncia: { id: "id-da-denuncia" } })
    expect(rpc).toHaveBeenCalledWith("report_provider_referral_note", {
      p_provider_id: id,
      p_referral_id: indicacaoId,
      p_reason: "Conteúdo impróprio",
    })
  })

  it("recusa denúncia sem sessão antes de chamar o banco", async () => {
    vi.mocked(resolverSessaoDaRequisicao).mockResolvedValueOnce({
      estado: "recusada",
      sessao: { motivo: "sem-sessao" },
    } as never)
    expect((await denunciar(req("POST", { motivo: "Ofensa" }), contextoDaNota)).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })

  it("recusa denúncia inválida e nota que não está visível", async () => {
    expect((await denunciar(req("POST", { motivo: "" }), contextoDaNota)).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockResolvedValue({ data: null, error: { code: "P0002" } })
    expect((await denunciar(req("POST", { motivo: "Ofensa" }), contextoDaNota)).status).toBe(404)
  })
})
