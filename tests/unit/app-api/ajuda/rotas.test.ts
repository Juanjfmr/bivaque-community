import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { GET, POST } from "web/app/api/app/ajuda/route"
import { resolverSessaoOuVisitante } from "web/lib/app-api/rota-do-app"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const mock = vi.hoisted(() => ({
  rpc: vi.fn(),
  servicoRpc: vi.fn(),
  criarServico: vi.fn(),
  chaveDeLimite: vi.fn((escopo: string, valor: string) => `${escopo}:hash:${valor}`),
  ipConfiavel: vi.fn(() => "203.0.113.5"),
  limitadorConfigurado: vi.fn(() => true),
}))

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({ createServerClient: mock.criarServico }))
vi.mock("web/lib/app-api/entrada-limite", () => ({
  chaveDeLimite: mock.chaveDeLimite,
  ipConfiavel: mock.ipConfiavel,
  limitadorConfigurado: mock.limitadorConfigurado,
}))

const USER = "20000000-0000-4000-8000-000000000001"
const OTHER = "20000000-0000-4000-8000-000000000002"
const CHAVE = "30000000-0000-4000-8000-000000000001"
const TICKET = "40000000-0000-4000-8000-000000000001"
const BASE = "http://localhost:3000/api/app/ajuda"
const CURSOR_ID = "40000000-0000-4000-8000-000000000099"
const CPF_DIGITOS = ["529", "982", "247", "25"].join("")
const CPF_COM_TRACO = `${CPF_DIGITOS.slice(0, 3)}.${CPF_DIGITOS.slice(3, 6)}.${CPF_DIGITOS.slice(6, 9)}-${CPF_DIGITOS.slice(9)}`
const CABECALHOS = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}

const leituras = {
  linhas: [] as Record<string, unknown>[],
  erro: null as { code?: string; message?: string } | null,
  filtros: [] as { coluna: string; valor: unknown }[],
  ordens: [] as string[],
  selecao: "",
  limite: 0,
}

function clienteDeLeitura() {
  const query: Record<string, unknown> = {}
  query["select"] = (campos: string) => {
    leituras.selecao = campos
    return query
  }
  query["eq"] = (coluna: string, valor: unknown) => {
    leituras.filtros.push({ coluna, valor })
    return query
  }
  query["order"] = (coluna: string) => {
    leituras.ordens.push(coluna)
    return query
  }
  query["limit"] = (valor: number) => {
    leituras.limite = valor
    return query
  }
  query["lt"] = (coluna: string, valor: unknown) => {
    leituras.filtros.push({ coluna: `lt:${coluna}`, valor })
    return query
  }
  query["or"] = (valor: string) => {
    leituras.filtros.push({ coluna: "or", valor })
    return query
  }
  // biome-ignore lint/suspicious/noThenProperty: reproduz o builder fluente do PostgREST
  Object.defineProperty(query, "then", {
    value: (resolve: (valor: unknown) => unknown) =>
      Promise.resolve(resolve({ data: leituras.linhas, error: leituras.erro })),
  })
  return { from: vi.fn(() => query) }
}

function autenticar(via: "cookie" | "bearer" = "cookie") {
  const cliente = clienteDeLeitura() as unknown as { rpc: typeof mock.rpc }
  cliente.rpc = mock.rpc
  vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
    estado: "autenticada",
    via,
    usuario: { id: USER, email: null, appMetadata: {} },
    cliente,
    cabecalhos: {},
    cookiesParaGravar: [],
  } as never)
}

function visitante() {
  vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
    estado: "recusada",
    sessao: { estado: "recusada", motivo: "sem-credencial" },
  } as never)
}

function pedido(corpo: Record<string, unknown>, headers: Record<string, string> = CABECALHOS) {
  return new NextRequest(BASE, {
    method: "POST",
    headers,
    body: JSON.stringify(corpo),
  })
}

function corpoValido(extra: Record<string, unknown> = {}) {
  return {
    assunto: "conta",
    texto: "  Nao consigo acessar a minha conta agora.  ",
    chave: CHAVE,
    ...extra,
  } as Record<string, unknown>
}

beforeEach(() => {
  vi.clearAllMocks()
  leituras.linhas = []
  leituras.erro = null
  leituras.filtros = []
  leituras.ordens = []
  leituras.selecao = ""
  leituras.limite = 0
  mock.chaveDeLimite.mockImplementation(
    (escopo: string, valor: string) => `${escopo}:hash:${valor}`,
  )
  mock.ipConfiavel.mockReturnValue("203.0.113.5")
  mock.limitadorConfigurado.mockReturnValue(true)
  mock.servicoRpc.mockReset()
  mock.criarServico.mockReturnValue({ rpc: mock.servicoRpc })
})

describe("POST /api/app/ajuda com conta", () => {
  beforeEach(() => {
    autenticar()
    mock.rpc.mockResolvedValue({ data: TICKET, error: null })
  })

  it("abre pela sessão e devolve só o id", async () => {
    const resposta = await POST(pedido(corpoValido()))
    expect(resposta.status).toBe(201)
    expect(await resposta.json()).toEqual({ id: TICKET })
    expect(mock.rpc).toHaveBeenCalledWith("open_support_ticket", {
      p_topic: "conta",
      p_body: "Nao consigo acessar a minha conta agora.",
      p_request_key: CHAVE,
    })
    expect(mock.criarServico).not.toHaveBeenCalled()
  })

  it("retorno com linha em vez de uuid não vaza answered_by", async () => {
    mock.rpc.mockResolvedValueOnce({
      data: { id: TICKET, answered_by: "50000000-0000-4000-8000-000000000001" },
      error: null,
    })
    const resposta = await POST(pedido(corpoValido()))
    expect(resposta.status).toBe(503)
    expect(JSON.stringify(await resposta.json())).not.toContain("answered_by")
  })

  it("recusa contato junto de uma sessão", async () => {
    const resposta = await POST(pedido(corpoValido({ contato: "pessoa@example.invalid" })))
    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toMatchObject({ erro: "contato-nao-permitido" })
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("recusa CPF no texto com mensagem clara", async () => {
    const resposta = await POST(
      pedido(corpoValido({ texto: "Meu CPF e 529.982.247-25 e nao consigo entrar." })),
    )
    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toMatchObject({ erro: "cpf-no-texto" })
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it.each([
    ["campo extra", corpoValido({ extra: "sim" })],
    ["assunto desconhecido", corpoValido({ assunto: "comunidade" })],
    ["texto curto", corpoValido({ texto: "curto" })],
    ["chave que não é uuid", corpoValido({ chave: "nao-e-uuid" })],
    ["sem chave", { assunto: "conta", texto: "Texto suficientemente longo." }],
  ])("corpo inválido (%s) é 400 antes do banco", async (_rotulo, corpo) => {
    const resposta = await POST(pedido(corpo))
    expect(resposta.status).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("recusa origem fora da lista e cabeçalho ausente antes do banco", async () => {
    expect(
      (await POST(pedido(corpoValido(), { ...CABECALHOS, origin: "https://fora.example" }))).status,
    ).toBe(403)
    expect((await POST(pedido(corpoValido(), { ...CABECALHOS, "x-bivaque-app": "" }))).status).toBe(
      403,
    )
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("mapeia os erros do banco sem ecoar mensagem", async () => {
    mock.rpc.mockResolvedValueOnce({ error: { code: "54000", message: "limite secreto" } })
    const limite = await POST(pedido(corpoValido()))
    expect(limite.status).toBe(429)
    expect(await limite.json()).toEqual({ erro: "limite" })

    mock.rpc.mockResolvedValueOnce({ error: { code: "22023", message: "detalhe secreto" } })
    const invalido = await POST(pedido(corpoValido()))
    expect(invalido.status).toBe(400)
    expect(JSON.stringify(await invalido.json())).not.toContain("secreto")

    mock.rpc.mockRejectedValueOnce(new Error("detalhe secreto"))
    const falha = await POST(pedido(corpoValido()))
    expect(falha.status).toBe(503)
    expect(JSON.stringify(await falha.json())).not.toContain("secreto")
  })
})

describe("POST /api/app/ajuda sem conta", () => {
  beforeEach(() => {
    visitante()
    mock.servicoRpc.mockImplementation((nome: string) => {
      if (nome === "support_guest_attempt") return Promise.resolve({ data: true, error: null })
      if (nome === "open_anonymous_support_ticket")
        return Promise.resolve({ data: TICKET, error: null })
      return Promise.resolve({ data: null, error: { message: "rpc inesperada" } })
    })
  })

  it("token inválido ou conflito nunca vira visitante: 401 antes de tudo", async () => {
    for (const motivo of ["token-invalido", "conflito", "sessao-invalida"]) {
      vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
        estado: "recusada",
        sessao: { estado: "recusada", motivo },
      } as never)
      const resposta = await POST(pedido(corpoValido({ contato: "pessoa@example.invalid" })))
      expect(resposta.status, motivo).toBe(401)
    }
    expect(mock.criarServico).not.toHaveBeenCalled()
    expect(mock.servicoRpc).not.toHaveBeenCalled()
  })

  it("abre com contato de e-mail, limitando por IP e por contato normalizado", async () => {
    const resposta = await POST(
      pedido(corpoValido({ contato: "  Pessoa@Example.invalid ", assunto: "entrar" })),
    )
    expect(resposta.status).toBe(202)
    expect(await resposta.json()).toEqual({ ok: true })
    expect(mock.chaveDeLimite).toHaveBeenCalledWith("ip", "203.0.113.5")
    expect(mock.chaveDeLimite).toHaveBeenCalledWith("email", "pessoa@example.invalid")
    expect(mock.chaveDeLimite).toHaveBeenCalledWith("global", "ajuda-visitante")
    expect(mock.servicoRpc).toHaveBeenNthCalledWith(1, "support_guest_attempt", {
      p_ip_hash: "ip:hash:203.0.113.5",
      p_contact_hash: "email:hash:pessoa@example.invalid",
      p_ip_max: 10,
      p_contact_max: 5,
      p_window_seconds: 600,
      p_global_hash: "global:hash:ajuda-visitante",
      p_global_max: 200,
      p_global_window_seconds: 3600,
    })
    expect(mock.servicoRpc).toHaveBeenNthCalledWith(2, "open_anonymous_support_ticket", {
      p_topic: "entrar",
      p_body: "Nao consigo acessar a minha conta agora.",
      p_contact: "Pessoa@Example.invalid",
      p_request_key: CHAVE,
    })
  })

  it("aceita telefone com DDD e normaliza o 55 na chave do contato", async () => {
    const resposta = await POST(pedido(corpoValido({ contato: "+55 (11) 91234-5678" })))
    expect(resposta.status).toBe(202)
    expect(mock.chaveDeLimite).toHaveBeenCalledWith("email", "11912345678")
    expect(mock.servicoRpc).toHaveBeenLastCalledWith("open_anonymous_support_ticket", {
      p_topic: "conta",
      p_body: "Nao consigo acessar a minha conta agora.",
      p_contact: "+55 (11) 91234-5678",
      p_request_key: CHAVE,
    })
  })

  it("exige contato e recusa contato inválido sem chamar o banco", async () => {
    const semContato = await POST(pedido(corpoValido()))
    expect(semContato.status).toBe(400)
    expect(await semContato.json()).toMatchObject({ erro: "contato-obrigatorio" })

    for (const contato of [
      "123",
      "sem-arroba.invalid",
      "1".repeat(30),
      "josé@example.invalid",
      "pessoa@example.x",
    ]) {
      const invalido = await POST(pedido(corpoValido({ contato })))
      expect(invalido.status, contato).toBe(400)
      expect(await invalido.json()).toMatchObject({ erro: "contato-invalido" })
    }
    expect(mock.servicoRpc).not.toHaveBeenCalled()
  })

  it("recusa CPF no contato com a frase do telefone", async () => {
    for (const contato of [CPF_DIGITOS, CPF_COM_TRACO]) {
      const resposta = await POST(pedido(corpoValido({ contato })))
      expect(resposta.status, contato).toBe(400)
      expect(await resposta.json()).toEqual({
        erro: "contato-invalido",
        mensagem: "Escreva o telefone com o DDD entre parênteses.",
      })
    }
    expect(mock.servicoRpc).not.toHaveBeenCalled()
  })

  it("recusa CPF dentro do e-mail sem chamar o banco", async () => {
    const resposta = await POST(pedido(corpoValido({ contato: `${CPF_DIGITOS}@example.invalid` })))
    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toMatchObject({ erro: "contato-invalido" })
    expect(mock.servicoRpc).not.toHaveBeenCalled()
  })

  it("aceita telefone com DDD cujos dígitos parecem CPF quando escritos com parênteses", async () => {
    const resposta = await POST(pedido(corpoValido({ contato: "(52) 99822-4725" })))
    expect(resposta.status).toBe(202)
    expect(await resposta.json()).toEqual({ ok: true })
  })

  it("recusa visita sem o cabeçalho do app ou com origem fora da lista", async () => {
    const contato = { contato: "pessoa@example.invalid" }
    expect(
      (await POST(pedido(corpoValido(contato), { ...CABECALHOS, origin: "https://fora.example" })))
        .status,
    ).toBe(403)
    expect(
      (await POST(pedido(corpoValido(contato), { ...CABECALHOS, "x-bivaque-app": "" }))).status,
    ).toBe(403)
    expect(mock.servicoRpc).not.toHaveBeenCalled()
  })

  it("falha fechado quando o limitador recusa, falha ou não está configurado", async () => {
    mock.servicoRpc.mockResolvedValueOnce({ data: false, error: null })
    expect((await POST(pedido(corpoValido({ contato: "pessoa@example.invalid" })))).status).toBe(
      429,
    )

    mock.servicoRpc.mockResolvedValueOnce({ data: null, error: { message: "sem banco" } })
    expect((await POST(pedido(corpoValido({ contato: "pessoa@example.invalid" })))).status).toBe(
      503,
    )

    mock.limitadorConfigurado.mockReturnValue(false)
    expect((await POST(pedido(corpoValido({ contato: "pessoa@example.invalid" })))).status).toBe(
      503,
    )
    expect(
      mock.servicoRpc.mock.calls.some(([nome]) => nome === "open_anonymous_support_ticket"),
    ).toBe(false)
  })
})

describe("GET /api/app/ajuda", () => {
  it("recusa ausência de sessão e sessão inválida", async () => {
    visitante()
    expect((await GET(new NextRequest(BASE))).status).toBe(401)
  })

  it("valida o cursor antes de consultar o banco", async () => {
    autenticar()
    for (const invalido of [
      "invalido",
      "1",
      "2026-12-20T13:00:00.000Z",
      `2026-12-20T13:00:00.000Z|${CURSOR_ID}|extra`,
      "2026-12-20T13:00:00.000Z|nao-e-uuid",
      `ontem|${CURSOR_ID}`,
    ]) {
      const resposta = await GET(new NextRequest(`${BASE}?depois=${encodeURIComponent(invalido)}`))
      expect(resposta.status, invalido).toBe(400)
    }
  })

  it("lê só os próprios chamados, sem answered_by, e pagina pelo cursor composto", async () => {
    autenticar()
    leituras.linhas = Array.from({ length: 21 }, (_, i) => ({
      id: `40000000-0000-4000-8000-0000000000${String(i).padStart(2, "0")}`,
      topic: i === 0 ? "entrar" : "conta",
      body: "Texto do chamado da pessoa.",
      status: i === 0 ? "answered" : "open",
      reply: i === 0 ? "Resposta da equipe." : null,
      created_at: "2026-12-20T12:00:00.000Z",
      answered_at: i === 0 ? "2026-12-21T12:00:00.000Z" : null,
      answered_by: "50000000-0000-4000-8000-000000000001",
    }))
    const depois = `2026-12-20T13:00:00.000Z|${CURSOR_ID}`
    const resposta = await GET(
      new NextRequest(`${BASE}?depois=${encodeURIComponent(depois)}&user_id=${OTHER}`),
    )
    expect(resposta.status).toBe(200)
    const corpo = (await resposta.json()) as {
      chamados: Record<string, unknown>[]
      proximo: string | null
    }
    expect(corpo.chamados).toHaveLength(20)
    expect(corpo.proximo).toBe("2026-12-20T12:00:00.000Z|40000000-0000-4000-8000-000000000019")
    expect(corpo.chamados[0]).toEqual({
      id: "40000000-0000-4000-8000-000000000000",
      assunto: "entrar",
      texto: "Texto do chamado da pessoa.",
      situacao: "respondido",
      criadoEm: "2026-12-20T12:00:00.000Z",
      respondidoEm: "2026-12-21T12:00:00.000Z",
      resposta: "Resposta da equipe.",
    })
    expect(JSON.stringify(corpo)).not.toContain("answered_by")
    expect(JSON.stringify(corpo)).not.toContain("50000000-0000-4000-8000-000000000001")
    expect(leituras.selecao).not.toContain("answered_by")
    expect(leituras.selecao).not.toContain("contact")
    expect(leituras.filtros).toContainEqual({ coluna: "user_id", valor: USER })
    expect(leituras.filtros).toContainEqual({
      coluna: "or",
      valor: `created_at.lt."2026-12-20T13:00:00.000Z",and(created_at.eq."2026-12-20T13:00:00.000Z",id.lt.${CURSOR_ID})`,
    })
    expect(leituras.ordens).toEqual(["created_at", "id"])
  })

  it("erro de leitura é 503 sem lista vazia", async () => {
    autenticar()
    leituras.erro = { code: "XX000", message: "boom" }
    const resposta = await GET(new NextRequest(BASE))
    expect(resposta.status).toBe(503)
    expect(JSON.stringify(await resposta.json())).not.toContain("boom")
  })
})

describe("resolvedor da Ajuda: visitante só sem credencial", () => {
  it("só a ausência de credencial vira visitante", async () => {
    vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    const visitante = await resolverSessaoOuVisitante(new NextRequest(BASE))
    expect(visitante).toMatchObject({ ok: true, sessao: null })
  })

  it.each(["token-invalido", "conflito", "sessao-invalida"])(
    "credencial recusada (%s) responde 401, nunca visitante",
    async (motivo) => {
      vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
        estado: "recusada",
        sessao: { estado: "recusada", motivo },
      } as never)
      const recusa = await resolverSessaoOuVisitante(new NextRequest(BASE))
      expect(recusa.ok).toBe(false)
      if (!recusa.ok) expect(recusa.resposta.status).toBe(401)
    },
  )

  it("servidor sem configuração responde 503", async () => {
    vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({ estado: "indisponivel" } as never)
    const recusa = await resolverSessaoOuVisitante(new NextRequest(BASE))
    expect(recusa.ok).toBe(false)
    if (!recusa.ok) expect(recusa.resposta.status).toBe(503)
  })
})
