import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { GET as perfilDeMembro } from "web/app/api/app/membros/[id]/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const USER = "20000000-0000-4000-8000-000000000001"
const ALVO = "30000000-0000-4000-8000-000000000002"
const BASE = "http://localhost:3000/api/app/membros"
const DATA = "2026-11-01T12:00:00.000Z"
const headers = { origin: "http://localhost:3000", "x-bivaque-app": "bivaque-spa" }
const context = { params: Promise.resolve({ id: ALVO }) }

type Opcoes = {
  visivel?: boolean | null
  bio?: string | null
  publicacoes?: unknown[]
  eventos?: unknown[]
  afiliacoes?: readonly { field: string; value: string; is_visible?: boolean }[]
  nome?: string | null
  cidade?: string | null
  confirmada?: unknown
  falha?:
    | "cidade"
    | "confirmada"
    | "visibilidade"
    | "perfil"
    | "bio"
    | "publicacoes"
    | "eventos"
    | "afiliacoes"
}

function mockClient(opcoes: Opcoes = {}) {
  const chamadas: Array<{ nome: string; args: Record<string, unknown> }> = []
  const tabelas: string[] = []
  const falhaDaRpc: Readonly<Record<string, string>> = {
    visibilidade: "member_profile_opens",
    bio: "get_profile_bio",
    publicacoes: "profile_posts_for",
    eventos: "profile_events_for",
    afiliacoes: "profile_affiliations_for",
    cidade: "member_profile_shared_city",
    confirmada: "member_profile_is_confirmed",
  }
  const rpc = vi.fn(async (nome: string, args: Record<string, unknown> = {}) => {
    chamadas.push({ nome, args })
    if (opcoes.falha !== undefined && falhaDaRpc[opcoes.falha] === nome) {
      return { data: null, error: { message: "segredo do banco" } }
    }
    if (nome === "member_profile_opens")
      return { data: opcoes.visivel === undefined ? true : opcoes.visivel, error: null }
    if (nome === "get_profile_bio")
      return { data: opcoes.bio === undefined ? "Apresentação pública" : opcoes.bio, error: null }
    if (nome === "profile_posts_for") return { data: opcoes.publicacoes ?? [], error: null }
    if (nome === "profile_events_for") return { data: opcoes.eventos ?? [], error: null }
    if (nome === "profile_affiliations_for") return { data: opcoes.afiliacoes ?? [], error: null }
    if (nome === "member_profile_shared_city")
      return { data: opcoes.cidade === undefined ? "Manaus" : opcoes.cidade, error: null }
    if (nome === "member_profile_is_confirmed")
      return { data: opcoes.confirmada ?? false, error: null }
    return { data: null, error: null }
  })
  const from = vi.fn((tabela: string) => {
    tabelas.push(tabela)
    const query: Record<string, unknown> = {}
    query["select"] = () => query
    query["eq"] = () => query
    query["maybeSingle"] = async () =>
      opcoes.falha === "perfil"
        ? { data: null, error: { message: "segredo do banco" } }
        : { data: { display_name: opcoes.nome === undefined ? "Carla Almeida" : opcoes.nome } }
    return query
  })
  return { client: { from, rpc } as never, chamadas, tabelas }
}

function authenticate(mock: ReturnType<typeof mockClient>) {
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: USER, email: "pessoa@example.invalid", appMetadata: {} },
    cliente: mock.client,
    cabecalhos: {},
  } as never)
}

function req(url = `${BASE}/${ALVO}`) {
  return new NextRequest(url, { method: "GET", headers })
}

async function json(response: Response) {
  return response.json() as Promise<Record<string, unknown>>
}

describe("GET /api/app/membros/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
  })

  it("GET /api/app/membros/[id] recusa ausência de sessão", async () => {
    expect((await perfilDeMembro(req(), context)).status).toBe(401)
  })

  it("id fora do formato é 404, sem consultar o banco", async () => {
    const mock = mockClient()
    authenticate(mock)
    const invalido = { params: Promise.resolve({ id: "nao-e-uuid" }) }
    expect((await perfilDeMembro(req(), invalido)).status).toBe(404)
    expect(mock.chamadas).toEqual([])
    expect(mock.tabelas).toEqual([])
  })

  it("mesma cidade devolve nome, apresentação, publicações, eventos e afiliação nula sem linhas", async () => {
    const mock = mockClient({
      publicacoes: [{ id: "p1", content: "Chegamos em Manaus no mês passado.", created_at: DATA }],
      eventos: [{ id: "e1", title: "Piquenique das famílias", starts_at: DATA }],
    })
    authenticate(mock)

    const resposta = await perfilDeMembro(req(), context)
    expect(resposta.status).toBe(200)
    expect(await json(resposta)).toEqual({
      membro: {
        id: ALVO,
        nome: "Carla Almeida",
        bio: "Apresentação pública",
        cidade: "Manaus",
        contaConfirmada: false,
        publicacoes: [{ id: "p1", texto: "Chegamos em Manaus no mês passado.", criadaEm: DATA }],
        eventos: [{ id: "e1", titulo: "Piquenique das famílias", comecaEm: DATA }],
        afiliacao: { armedForce: null, om: null },
      },
    })
  })

  it("só a Força ligada pelo dono volta; a OM fica nula", async () => {
    const mock = mockClient({
      afiliacoes: [{ field: "armed_force", value: "marinha", is_visible: true }],
    })
    authenticate(mock)

    const corpo = await json(await perfilDeMembro(req(), context))
    expect((corpo["membro"] as Record<string, unknown>)["afiliacao"]).toEqual({
      armedForce: "marinha",
      om: null,
    })
  })

  it("só a OM ligada pelo dono volta; a Força fica nula", async () => {
    const mock = mockClient({
      afiliacoes: [{ field: "om", value: "1º BIS", is_visible: true }],
    })
    authenticate(mock)

    const corpo = await json(await perfilDeMembro(req(), context))
    expect((corpo["membro"] as Record<string, unknown>)["afiliacao"]).toEqual({
      armedForce: null,
      om: "1º BIS",
    })
  })

  it("linha fora do contrato ou Força fora do enum é ignorada, nunca exibida", async () => {
    const mock = mockClient({
      afiliacoes: [
        { field: "armed_force", value: "fuzileiros", is_visible: true },
        { field: "posto", value: "coronel", is_visible: true },
        { field: "om", value: "CMA", is_visible: true },
      ],
    })
    authenticate(mock)

    const corpo = await json(await perfilDeMembro(req(), context))
    expect((corpo["membro"] as Record<string, unknown>)["afiliacao"]).toEqual({
      armedForce: null,
      om: "CMA",
    })
  })

  it("o viewer é o da sessão, nunca um id vindo do pedido", async () => {
    const mock = mockClient()
    authenticate(mock)
    await perfilDeMembro(req(`${BASE}/${ALVO}?p_viewer_user_id=outra-pessoa`), context)

    for (const chamada of mock.chamadas) {
      if (chamada.nome === "get_profile_bio") {
        // A bio segue a visibilidade da RLS: só o alvo vai no argumento.
        expect(chamada.args["p_user_id"]).toBe(ALVO)
        continue
      }
      if (
        chamada.nome === "profile_affiliations_for" ||
        chamada.nome.startsWith("member_profile_")
      ) {
        // Estas RPCs leem o auth.uid() da sessão: só o alvo vai no argumento.
        expect(chamada.args).toEqual({ p_target_user_id: ALVO })
        continue
      }
      expect(chamada.args["p_viewer_user_id"], chamada.nome).toBe(USER)
      expect(chamada.args["p_target_user_id"], chamada.nome).toBe(ALVO)
    }
    expect(mock.chamadas.map((chamada) => chamada.nome)).toEqual([
      "member_profile_opens",
      "get_profile_bio",
      "profile_posts_for",
      "profile_events_for",
      "profile_affiliations_for",
      "member_profile_shared_city",
      "member_profile_is_confirmed",
    ])
  })

  // Outra cidade, bloqueio e suspensão chegam à rota como o mesmo `false`; quem
  // prova cada motivo é o pgTAP (member-profile-opens.sql).
  it.each([false, null])(
    "perfil que não abre (%s) é o mesmo 404 e não lê mais nada",
    async (visivel) => {
      const mock = mockClient({ visivel })
      authenticate(mock)

      const resposta = await perfilDeMembro(req(), context)
      expect(resposta.status).toBe(404)
      expect(await json(resposta)).toEqual({ erro: "membro-nao-encontrado" })
      expect(mock.tabelas).toEqual([])
      expect(mock.chamadas.map((chamada) => chamada.nome)).toEqual(["member_profile_opens"])
    },
  )

  it("não devolve nível, método, posto nem contadores do alvo; afiliação só dentro de membro.afiliacao", async () => {
    const mock = mockClient({
      afiliacoes: [
        { field: "armed_force", value: "marinha", is_visible: true },
        { field: "om", value: "CMA", is_visible: true },
      ],
    })
    authenticate(mock)

    const corpo = await json(await perfilDeMembro(req(), context))
    const membro = corpo["membro"] as Record<string, unknown>
    expect(Object.keys(membro).sort()).toEqual([
      "afiliacao",
      "bio",
      "cidade",
      "contaConfirmada",
      "eventos",
      "id",
      "nome",
      "publicacoes",
    ])
    for (const proibida of [
      "forca",
      "om",
      "posto",
      "unidade",
      "nivel",
      "metodo",
      "confirmadaEm",
      "localidade",
      "contadores",
      "selo",
      "verificado",
    ]) {
      expect(Object.hasOwn(membro, proibida), proibida).toBe(false)
    }
    expect(membro["afiliacao"]).toEqual({ armedForce: "marinha", om: "CMA" })
  })

  it.each([
    [true, true],
    [false, false],
    // Só o `true` do banco vira selo: nível ou método nunca passam adiante.
    [2, false],
    ["document", false],
  ])("conta confirmada do banco %s vira %s", async (confirmada, esperado) => {
    const mock = mockClient({ confirmada })
    authenticate(mock)
    const corpo = await json(await perfilDeMembro(req(), context))
    expect((corpo["membro"] as Record<string, unknown>)["contaConfirmada"]).toBe(esperado)
  })

  it("sem cidade em comum devolve texto vazio", async () => {
    const mock = mockClient({ cidade: null })
    authenticate(mock)
    const corpo = await json(await perfilDeMembro(req(), context))
    expect((corpo["membro"] as Record<string, unknown>)["cidade"]).toBe("")
  })

  it("perfil sem nome devolve nome vazio, não inventa identidade", async () => {
    const mock = mockClient({ nome: null })
    authenticate(mock)
    const corpo = await json(await perfilDeMembro(req(), context))
    expect((corpo["membro"] as Record<string, unknown>)["nome"]).toBe("")
  })

  it.each([
    ["visibilidade", "visibilidade"],
    ["perfil", "perfil"],
    ["bio", "bio"],
    ["publicações", "publicacoes"],
    ["eventos", "eventos"],
    ["afiliação", "afiliacoes"],
    ["cidade", "cidade"],
    ["conta confirmada", "confirmada"],
  ])("falha de leitura em %s vira 503, sem eco do banco", async (_rotulo, falha) => {
    const mock = mockClient({ falha: falha as Opcoes["falha"] })
    authenticate(mock)

    const resposta = await perfilDeMembro(req(), context)
    expect(resposta.status).toBe(503)
    expect(await json(resposta)).toEqual({ erro: "leitura-indisponivel" })
  })
})
