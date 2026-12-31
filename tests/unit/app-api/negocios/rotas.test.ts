import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { POST as criar, OPTIONS as opcoesCriar } from "web/app/api/app/negocios/[id]/pedidos/route"
import { GET as detalhe, OPTIONS as opcoesDetalhe } from "web/app/api/app/negocios/[id]/route"
import { GET as listar, OPTIONS as opcoesLista } from "web/app/api/app/negocios/route"
import {
  PATCH as acaoDoPedido,
  OPTIONS as opcoesPedido,
  GET as pedido,
} from "web/app/api/app/pedidos/[id]/route"
import { OPTIONS as opcoesPedidos, GET as pedidos } from "web/app/api/app/pedidos/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"
import { log } from "web/lib/logger"
import { requestInputFromBody } from "web/lib/service-requests/request-form"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const BASE = "http://localhost:3000/api/app"
const ID = "10000000-0000-4000-8000-000000000001"
const USER = "10000000-0000-4000-8000-000000000010"
const CIDADE = "10000000-0000-4000-8000-000000000020"
const COMUNIDADE = "10000000-0000-4000-8000-000000000030"
const PEDIDO = "10000000-0000-4000-8000-000000000040"
const CHAVE = "10000000-0000-4000-8000-000000000050"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}
const contexto = { params: Promise.resolve({ id: ID }) }
const contextoPedido = { params: Promise.resolve({ id: PEDIDO }) }
const negocio = {
  id: ID,
  display_name: "Climatiza",
  category: "assistencia_tecnica",
  bio: "Instalação e manutenção",
  opening_hours: "Seg a sex, 8h às 18h",
  neighborhoods_served: ["Centro", "Flores"],
  service_modes: ["garantia", "em_casa"],
  payment_methods: ["pix"],
  provider_catalog_items: [{ count: 1 }],
  provider_portfolio_photos: [{ count: 2 }],
  owner_user_id: "outro",
  seed_referrals_count: 4,
  instagram_handle: null,
  external_url: null,
  provider_reach: [{ scope_type: "community", scope_id: COMUNIDADE, active: true }],
}
const linhaPedido = {
  id: PEDIDO,
  provider_id: ID,
  requester_user_id: USER,
  provider_user_id: "10000000-0000-4000-8000-000000000011",
  description: "Limpar o ar-condicionado",
  when_text: "Nesta semana",
  status: "open",
  category: "assistencia_tecnica",
  region: null,
  created_at: "2026-11-05T12:00:00Z",
  updated_at: "2026-11-05T12:00:00Z",
  conversation_id: "10000000-0000-4000-8000-000000000060",
  provider_profiles: { display_name: "Climatiza" },
}

type Opcoes = {
  semCidade?: boolean
  negocio?: (Omit<typeof negocio, "owner_user_id"> & { owner_user_id: string | null }) | null
  negocios?: (typeof negocio)[]
  pedido?: typeof linhaPedido | null
  pedidos?: (typeof linhaPedido)[]
  erroTabela?: string
  erroRpc?: string
  rpcSemId?: boolean
  erroFoto?: boolean
  comFoto?: boolean
  /** O que a RLS deixa esta sessão ler da vila (decisão 0005). */
  marcas?: { provider_id: string; relation: string }[]
  /** V1-005: ids que o banco devolve como ocultos por relato de segurança. */
  ocultos?: string[]
  erroOcultos?: boolean
  pausas?: { provider_id: string; closed_today: boolean; back_on: string | null }[]
  erroPausas?: boolean
  notas?: { provider_id: string; quote: string; neighborhood: string | null }[]
  erroNotas?: boolean
  comWhatsApp?: string[]
  erroWhatsApp?: boolean
  erroIndicacoes?: boolean
  /** Ids que a tabela de favoritos devolve para a própria pessoa. */
  favoritos?: string[]
  /** Bairro do perfil de quem lê. */
  meuBairro?: string
}

function cliente(opcoes: Opcoes = {}) {
  const filtros: { tabela: string; coluna: string; valor: unknown }[] = []
  const alcances: string[] = []
  const cursores: { tabela: string; coluna: string; valor: unknown }[] = []
  const exclusoes: { tabela: string; coluna: string; operador: string; valor: unknown }[] = []
  const inclusoes: { tabela: string; coluna: string; valor: unknown }[] = []
  const selecoes: { tabela: string; campos: string }[] = []
  // O banco muda de estado quando a RPC de cancelar/encerrar roda: a rota relê
  // o pedido depois da ação, e o mock precisa devolver a situação nova.
  let situacaoAposAcao: string | null = null
  const rpc = vi.fn(async (nome: string) => {
    if (nome === "get_provider_contact_phones") {
      return { data: [{ contact_phone: "+5592999999999", secondary_phone: null }], error: null }
    }
    // RUN-179: a distância é calculada por linha pelo banco, do ponto de vista
    // de quem lê. Sem origem no perfil, o banco responde null.
    if (nome === "service_request_distance") return { data: null, error: null }
    if (nome === "get_profile_neighborhood") return { data: opcoes.meuBairro ?? null, error: null }
    if (nome === "count_provider_referrals") {
      return opcoes.erroIndicacoes
        ? { data: null, error: { code: "PGRST202", message: "RPC ausente" } }
        : { data: [{ provider_id: ID, total: 7 }], error: null }
    }
    if (nome === "provider_pauses") {
      return opcoes.erroPausas
        ? { data: null, error: { code: "XX000", message: "segredo do Postgres" } }
        : { data: opcoes.pausas ?? [], error: null }
    }
    if (nome === "providers_with_whatsapp") {
      return opcoes.erroWhatsApp
        ? { data: null, error: { code: "XX000", message: "segredo do Postgres" } }
        : { data: (opcoes.comWhatsApp ?? []).map((id) => ({ provider_id: id })), error: null }
    }
    if (nome === "provider_referral_quotes") {
      return opcoes.erroNotas
        ? { data: null, error: { code: "XX000", message: "segredo do Postgres" } }
        : { data: opcoes.notas ?? [], error: null }
    }
    if (nome === "hidden_provider_ids") {
      return opcoes.erroOcultos
        ? { data: null, error: { code: "XX000", message: "segredo do Postgres" } }
        : { data: opcoes.ocultos ?? [], error: null }
    }
    if (nome === "cancel_service_request" && !opcoes.erroRpc) situacaoAposAcao = "cancelled"
    if (nome === "close_service_request" && !opcoes.erroRpc) situacaoAposAcao = "closed"
    return {
      data: opcoes.erroRpc || opcoes.rpcSemId ? null : PEDIDO,
      error: opcoes.erroRpc ? { code: opcoes.erroRpc, message: "segredo do Postgres" } : null,
    }
  })
  const assinar = vi.fn(async () => ({
    data: opcoes.erroFoto ? null : { signedUrl: "https://midia.example.invalid/assinada" },
    error: opcoes.erroFoto ? { message: "segredo do storage" } : null,
  }))
  const from = vi.fn((tabela: string) => {
    const resposta = (unico = false) => {
      if (opcoes.erroTabela === tabela)
        return { data: null, error: { code: "XX000", message: "segredo do Postgres" } }
      if (tabela === "locality_memberships")
        return {
          data: opcoes.semCidade
            ? null
            : { locality_id: CIDADE, localities: { city_name: "Manaus" } },
          error: null,
        }
      if (tabela === "provider_village_marks") return { data: opcoes.marcas ?? [], error: null }
      if (tabela === "neighborhoods")
        return {
          data: [
            { name: "Adrianópolis", center_lat: 0, center_lng: 0 },
            { name: "Flores", center_lat: 0, center_lng: 0.02 },
          ],
          error: null,
        }
      if (tabela === "communities") return { data: [{ id: COMUNIDADE }], error: null }
      if (tabela === "provider_profiles")
        return {
          data: unico
            ? opcoes.negocio === undefined
              ? negocio
              : opcoes.negocio
            : (opcoes.negocios ?? [negocio]),
          error: null,
        }
      if (tabela === "provider_catalog_items")
        return {
          data: [{ id: "s1", title: "Limpeza", description: null, price_cents: 15000 }],
          error: null,
        }
      if (tabela === "provider_portfolio_photos")
        return {
          data: opcoes.comFoto
            ? [
                { provider_id: ID, photo_path: "privado/foto.jpg", caption: "Trabalho" },
                { provider_id: ID, photo_path: "privado/sem-arquivo.jpg", caption: null },
              ]
            : [],
          error: null,
        }
      if (tabela === "provider_favorites")
        return {
          data: opcoes.favoritos?.map((id) => ({ provider_id: id })) ?? null,
          error: null,
        }
      if (tabela === "service_requests") {
        const comEstado = (linha: typeof linhaPedido | null) =>
          linha === null || situacaoAposAcao === null
            ? linha
            : { ...linha, status: situacaoAposAcao }
        return {
          data: unico
            ? comEstado(opcoes.pedido === undefined ? linhaPedido : opcoes.pedido)
            : (opcoes.pedidos ?? [linhaPedido]).map((linha) => comEstado(linha)),
          error: null,
        }
      }
      throw new Error(`Tabela inesperada: ${tabela}`)
    }
    const query: Record<string, unknown> = {}
    query["select"] = (campos: string) => {
      selecoes.push({ tabela, campos })
      return query
    }
    query["eq"] = (coluna: string, valor: unknown) => {
      filtros.push({ tabela, coluna, valor })
      return query
    }
    query["or"] = (filtro: string) => {
      alcances.push(filtro)
      return query
    }
    query["not"] = (coluna: string, operador: string, valor: unknown) => {
      exclusoes.push({ tabela, coluna, operador, valor })
      return query
    }
    query["gt"] = (coluna: string, valor: unknown) => {
      cursores.push({ tabela, coluna, valor })
      return query
    }
    for (const metodo of ["order", "limit", "range"]) query[metodo] = () => query
    query["in"] = (coluna: string, valor: unknown) => {
      inclusoes.push({ tabela, coluna, valor })
      return query
    }
    query["maybeSingle"] = async () => resposta(true)
    // biome-ignore lint/suspicious/noThenProperty: o builder PostgREST é awaitable
    Object.defineProperty(query, "then", {
      value: (resolve: (valor: unknown) => unknown) => Promise.resolve(resolve(resposta())),
    })
    return query
  })
  return {
    client: {
      from,
      rpc,
      storage: {
        from: () => ({
          createSignedUrl: assinar,
          createSignedUrls: async (caminhos: string[], validade: number) => ({
            data: caminhos.map((path) => ({
              path,
              signedUrl:
                validade === 300 && !path.endsWith("sem-arquivo.jpg")
                  ? "https://midia.example.invalid/capa"
                  : "",
            })),
            error: opcoes.erroFoto ? { message: "segredo do storage" } : null,
          }),
        }),
      },
    } as never,
    from,
    filtros,
    alcances,
    cursores,
    exclusoes,
    inclusoes,
    selecoes,
    rpc,
    assinar,
  }
}

/**
 * As ESCRITAS do pedido (cancelar/encerrar). A distância por linha é leitura e
 * passou a acontecer em toda resposta de pedido (RUN-179) — não é escrita.
 */
function escritas(mock: ReturnType<typeof cliente>) {
  return mock.rpc.mock.calls.filter(([nome]) => nome !== "service_request_distance")
}

function autenticar(mock: ReturnType<typeof cliente>) {
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: USER, email: "membro@example.invalid", appMetadata: {} },
    cliente: mock.client,
    cabecalhos: {},
  } as never)
}

function req(caminho: string, method = "GET", body?: string, cabecalhos = headers) {
  return new NextRequest(`${BASE}/${caminho}`, {
    method,
    headers: cabecalhos,
    ...(body === undefined ? {} : { body }),
  })
}

const corpo = JSON.stringify({
  descricao: "Limpar o ar-condicionado",
  quando: "Nesta semana",
  chave: CHAVE,
})
const rotas = [
  ["lista de negócios", () => listar(req("negocios"))],
  ["ficha", () => detalhe(req(`negocios/${ID}`), contexto)],
  ["criação", () => criar(req(`negocios/${ID}/pedidos`, "POST", corpo), contexto)],
  ["meus pedidos", () => pedidos(req("pedidos"))],
  ["pedido", () => pedido(req(`pedidos/${PEDIDO}`), contextoPedido)],
] as const

describe("F07 — rotas sob a sessão", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
  })

  it.each(rotas)("%s exige sessão", async (_nome, chamar) => {
    expect((await chamar()).status).toBe(401)
  })

  it.each(rotas)("%s traduz indisponibilidade de sessão", async (_nome, chamar) => {
    resolver.mockResolvedValue({ estado: "indisponivel" } as never)
    expect((await chamar()).status).toBe(503)
  })

  it.each([opcoesLista, opcoesDetalhe, opcoesCriar, opcoesPedidos, opcoesPedido])(
    "preflight aceita só a origem permitida",
    (opcoes) => {
      expect(opcoes(req("negocios", "OPTIONS")).status).toBe(204)
      expect(
        opcoes(
          req("negocios", "OPTIONS", undefined, {
            ...headers,
            origin: "https://fora.example.invalid",
          }),
        ).status,
      ).toBe(403)
    },
  )

  it.each([
    { ...headers, origin: "https://fora.example.invalid" },
    { ...headers, "x-bivaque-app": "errado" },
    { "content-type": "application/json", origin: headers.origin },
  ])("recusa escrita sem a porta correta antes do banco", async (cabecalhos) => {
    const mock = cliente()
    autenticar(mock)
    expect(
      (await criar(req(`negocios/${ID}/pedidos`, "POST", corpo, cabecalhos), contexto)).status,
    ).toBe(403)
    expect(mock.from).not.toHaveBeenCalled()
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("salvos=1 lê só os favoritos da própria sessão e marca cada um como salvo", async () => {
    const mock = cliente({ favoritos: [ID] })
    autenticar(mock)
    const resposta = await listar(req("negocios?salvos=1&user_id=outro"))
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).negocios).toMatchObject([{ id: ID, salvo: true }])
    expect(mock.filtros).toContainEqual({
      tabela: "provider_favorites",
      coluna: "user_id",
      valor: USER,
    })
    expect(mock.inclusoes).toContainEqual({
      tabela: "provider_profiles",
      coluna: "id",
      valor: [ID],
    })
  })

  it("manda a distância pelo bairro mais próximo, só com bairro no perfil", async () => {
    autenticar(cliente({ meuBairro: "Adrianópolis" }))
    const com = await (await listar(req("negocios"))).json()
    expect(com.negocios[0].distanciaKm).toBe(2.2)
    autenticar(cliente())
    const sem = await (await listar(req("negocios"))).json()
    expect(sem.negocios[0]).not.toHaveProperty("distanciaKm")
  })

  it("diz se está aberto só para quem informou os dias, e nunca em pausa", async () => {
    const sempre = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((dia) => [dia, [[0, 1440]]]))
    const ler = async (opcoes: Parameters<typeof cliente>[0]) => {
      autenticar(cliente(opcoes))
      return (await (await listar(req("negocios"))).json()).negocios[0]
    }
    expect(await ler({})).not.toHaveProperty("agora")
    const comDias = [{ ...negocio, weekly_hours: sempre }]
    expect((await ler({ negocios: comDias })).agora).toMatchObject({
      quando: expect.arrayContaining(["aberto", "amanha"]),
      tom: "ok",
      detalhe: "24 horas",
    })
    const pausas = [{ provider_id: ID, closed_today: true, back_on: null }]
    expect((await ler({ negocios: comDias, pausas })).agora.quando).toEqual(["amanha"])
  })

  it("salvos=1 falha fechado quando os favoritos não são lidos", async () => {
    const mock = cliente({ erroTabela: "provider_favorites" })
    autenticar(mock)
    expect((await listar(req("negocios?salvos=1"))).status).toBe(503)
  })

  it("a marca da vila sai na lista e na página só quando o banco a entrega à sessão", async () => {
    autenticar(cliente({ marcas: [{ provider_id: ID, relation: "lives" }] }))
    expect((await (await listar(req("negocios"))).json()).negocios[0].vila).toBe("mora")
    expect((await (await detalhe(req(`negocios/${ID}`), contexto)).json()).negocio.vila).toBe(
      "mora",
    )
    // Quem é de fora, ou falha na leitura: nenhum campo e nenhum parâmetro que mude isso.
    for (const mock of [cliente(), cliente({ erroTabela: "provider_village_marks" })]) {
      autenticar(mock)
      for (const resposta of [
        await listar(req("negocios?vila=1&lente=vila&bairro=Vila%20Ajuricaba")),
        await detalhe(req(`negocios/${ID}?vila=1`), contexto),
      ]) {
        expect(resposta.status).toBe(200)
        expect(await resposta.text()).not.toMatch(/vila/i)
      }
    }
  })

  it("lista categorias e negócios só na cidade current, sem aceitar escopo da query", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await listar(req("negocios?locality_id=injetada&user_id=outro"))
    expect(resposta.status).toBe(200)
    const dados = await resposta.json()
    expect(dados.cidade).toBe("Manaus")
    expect(dados.negocios).toEqual([
      {
        id: ID,
        nome: "Climatiza",
        categoria: "assistencia_tecnica",
        categoriaNome: "Assistência técnica",
        descricao: "Instalação e manutenção",
        reivindicado: true,
        indicacoes: 7,
        bairros: ["Centro", "Flores"],
        modos: ["garantia", "em_casa"],
        aceitaCartao: false,
        totalFotos: 2,
        completo: 35,
        foto: null,
        temWhatsApp: false,
        pausa: null,
        nota: null,
      },
    ])
    expect(dados.categorias).toContainEqual({
      id: "assistencia_tecnica",
      nome: "Assistência técnica",
    })
    expect(mock.filtros).toContainEqual({
      tabela: "locality_memberships",
      coluna: "kind",
      valor: "current",
    })
    expect(mock.filtros).toContainEqual({
      tabela: "locality_memberships",
      coluna: "user_id",
      valor: USER,
    })
    expect(mock.filtros).toContainEqual({
      tabela: "communities",
      coluna: "locality_id",
      valor: CIDADE,
    })
    expect(mock.alcances[0]).toContain(CIDADE)
    expect(mock.alcances[0]).toContain(COMUNIDADE)
    expect(JSON.stringify(dados)).not.toMatch(/owner_user_id|contact_phone|provider_reach/)
  })

  it("a lista traz a capa assinada, e falha na foto não derruba os negócios", async () => {
    autenticar(cliente({ comFoto: true }))
    const comCapa = await (await listar(req("negocios"))).json()
    expect(comCapa.negocios[0].foto).toBe("https://midia.example.invalid/capa")
    expect(JSON.stringify(comCapa)).not.toContain("privado/foto.jpg")
    autenticar(cliente({ comFoto: true, erroFoto: true }))
    const resposta = await listar(req("negocios"))
    expect(resposta.status).toBe(200)
    const semCapa = await resposta.json()
    expect(semCapa.negocios[0].foto).toBeNull()
    expect(semCapa.comFotos).toBe(0)
  })

  it("a lista mostra a pausa que vale hoje, e falha nela não derruba os negócios", async () => {
    const pausas = [{ provider_id: ID, closed_today: true, back_on: null }]
    autenticar(cliente({ pausas }))
    const comPausa = await (await listar(req("negocios"))).json()
    expect(comPausa.negocios[0].pausa).toEqual({ hoje: true, voltaEm: null })
    autenticar(cliente({ erroPausas: true }))
    const resposta = await listar(req("negocios"))
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).negocios[0].pausa).toBeNull()
  })

  it("a lista traz a frase de quem indicou sem dizer quem, e falha nela não derruba", async () => {
    const notas = [{ provider_id: ID, quote: "Veio no dia", neighborhood: "Centro", author: "x" }]
    autenticar(cliente({ notas }))
    const comNota = await (await listar(req("negocios"))).json()
    expect(comNota.negocios[0].nota).toEqual({ texto: "Veio no dia", bairro: "Centro" })
    autenticar(cliente({ erroNotas: true }))
    const resposta = await listar(req("negocios"))
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).negocios[0].nota).toBeNull()
  })

  it("diz quem tem WhatsApp sem mandar o número, e falha nisso só tira o botão", async () => {
    const mock = cliente({ comWhatsApp: [ID] })
    autenticar(mock)
    const dados = await (await listar(req("negocios?lote=1"))).json()
    expect(dados.negocios[0].temWhatsApp).toBe(true)
    expect(JSON.stringify(dados)).not.toContain("999999999")
    expect(mock.rpc.mock.calls.map(([nome]) => nome)).not.toContain("get_provider_contact_phones")
    autenticar(cliente({ erroWhatsApp: true }))
    const resposta = await listar(req("negocios?lote=1"))
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).negocios[0].temWhatsApp).toBe(false)
  })

  it("só a lista em lote traz as fotos da linha, sem o caminho nem a que não assina", async () => {
    autenticar(cliente({ comFoto: true }))
    const lote = await (await listar(req("negocios?lote=1"))).json()
    expect(lote.negocios[0].fotos).toEqual(["https://midia.example.invalid/capa"])
    expect(JSON.stringify(lote)).not.toContain("privado/")
    autenticar(cliente({ comFoto: true }))
    expect((await (await listar(req("negocios"))).json()).negocios[0]).not.toHaveProperty("fotos")
  })

  it("a ficha diz como atende, o que aceita de pagamento e quando volta das férias", async () => {
    const pausas = [{ provider_id: ID, closed_today: false, back_on: "2027-01-10" }]
    autenticar(cliente({ pausas }))
    const resposta = await detalhe(req(`negocios/${ID}`), contexto)
    expect((await resposta.json()).negocio).toMatchObject({
      modos: ["em_casa", "garantia"],
      pagamentos: ["pix"],
      pausa: { hoje: false, voltaEm: "2027-01-10" },
    })
    autenticar(cliente({ erroPausas: true }))
    const falha = await detalhe(req(`negocios/${ID}`), contexto)
    expect(falha.status).toBe(503)
    expect(await falha.text()).not.toContain("segredo")
  })

  it("lote para busca local respeita a sessão e o teto de cem resumos", async () => {
    const mock = cliente({ negocios: Array.from({ length: 101 }, () => negocio) })
    autenticar(mock)
    const dados = await (await listar(req("negocios?lote=1"))).json()
    expect(dados.negocios).toHaveLength(100)
    expect(dados.proximo).toBeTruthy()
    expect(dados.negocios[0].salvo).toBe(false)
    expect(dados.negocios[0]).not.toHaveProperty("telefone")
    expect(mock.filtros).toContainEqual({
      tabela: "provider_favorites",
      coluna: "user_id",
      valor: USER,
    })
    autenticar(cliente({ erroTabela: "provider_favorites" }))
    expect((await listar(req("negocios?lote=1"))).status).toBe(503)
  })

  it("lista vazia é resultado válido quando o banco respondeu", async () => {
    autenticar(cliente({ negocios: [] }))
    const resposta = await listar(req("negocios"))
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).negocios).toEqual([])
  })

  it("filtra categoria validada no banco", async () => {
    const mock = cliente()
    autenticar(mock)
    expect((await listar(req("negocios?categoria=pets"))).status).toBe(200)
    expect(mock.filtros).toContainEqual({
      tabela: "provider_profiles",
      coluna: "category",
      valor: "pets",
    })
  })

  it.each(["categoria=inventada", "depois=invalido"])(
    "recusa filtro inválido %s",
    async (query) => {
      const mock = cliente()
      autenticar(mock)
      expect((await listar(req(`negocios?${query}`))).status).toBe(400)
      expect(mock.from).not.toHaveBeenCalled()
    },
  )

  it.each(rotas.slice(0, 3))("%s recusa conta sem cidade", async (_nome, chamar) => {
    autenticar(cliente({ semCidade: true }))
    expect((await chamar()).status).toBe(403)
  })

  it("a ficha devolve os serviços e a foto assinada, sem caminho ou dono", async () => {
    const mock = cliente({ comFoto: true })
    autenticar(mock)
    const resposta = await detalhe(req(`negocios/${ID}`), contexto)
    expect(resposta.status).toBe(200)
    const dados = await resposta.json()
    expect(dados.negocio).toMatchObject({
      id: ID,
      nome: "Climatiza",
      cidade: "Manaus",
      podePedir: true,
      servicos: [{ id: "s1", titulo: "Limpeza", descricao: null, precoCentavos: 15000 }],
      horario: "Seg a sex, 8h às 18h",
      bairros: ["Centro", "Flores"],
      foto: "https://midia.example.invalid/capa",
      // A linha reservada sem arquivo fica de fora, sem derrubar a ficha.
      fotos: [{ url: "https://midia.example.invalid/capa", descricao: "Trabalho" }],
    })
    expect(JSON.stringify(dados)).not.toMatch(/privado\/foto|owner_user_id|contact_phone/)
  })

  it.each([detalhe, criar])("negócio fora do alcance é 404", async (chamar) => {
    autenticar(cliente({ negocio: null }))
    expect((await chamar(req(`negocios/${ID}`, "POST", corpo), contexto)).status).toBe(404)
  })

  it("não oferece pedir serviço ao próprio negócio", async () => {
    autenticar(cliente({ negocio: { ...negocio, owner_user_id: USER } }))
    const resposta = await detalhe(req(`negocios/${ID}`), contexto)
    expect((await resposta.json()).negocio.podePedir).toBe(false)
    expect((await criar(req(`negocios/${ID}/pedidos`, "POST", corpo), contexto)).status).toBe(403)
  })

  it("recusa pedido em ficha sem responsável antes de geocodificar o CEP", async () => {
    const mock = cliente({ negocio: { ...negocio, owner_user_id: null } })
    autenticar(mock)
    const resposta = await criar(
      req(
        `negocios/${ID}/pedidos`,
        "POST",
        JSON.stringify({ descricao: "Limpar o ar-condicionado", cep: "69000000" }),
      ),
      contexto,
    )
    expect(resposta.status).toBe(409)
    expect(await resposta.json()).toEqual({
      erro: "ficha-sem-responsavel",
      mensagem: "Esta ficha ainda não tem responsável. Fale pelo WhatsApp da ficha.",
    })
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("ficha comunitária devolve contatos da RPC e não oferece pedir orçamento", async () => {
    const mock = cliente({ negocio: { ...negocio, owner_user_id: null } })
    autenticar(mock)
    const resposta = await detalhe(req(`negocios/${ID}`), contexto)
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).negocio).toMatchObject({
      reivindicado: false,
      indicacoes: 7,
      podePedir: false,
      telefone: "+5592999999999",
      telefoneSecundario: null,
    })
    expect(mock.rpc).toHaveBeenCalledWith("get_provider_contact_phones", { p_provider_id: ID })
  })

  it.each([
    "{",
    "[]",
    "null",
    "{}",
    '{"descricao":17}',
    '{"descricao":" "}',
    JSON.stringify({ descricao: "a".repeat(501) }),
    JSON.stringify({ descricao: "Bom", quando: 1 }),
    JSON.stringify({ descricao: "Bom", quando: "a".repeat(121) }),
    JSON.stringify({ descricao: "Bom", chave: "a".repeat(201) }),
  ])("recusa corpo inválido antes do banco", async (body) => {
    const mock = cliente()
    autenticar(mock)
    expect((await criar(req(`negocios/${ID}/pedidos`, "POST", body), contexto)).status).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("exige JSON na escrita", async () => {
    autenticar(cliente())
    expect(
      (
        await criar(
          req(`negocios/${ID}/pedidos`, "POST", corpo, {
            ...headers,
            "content-type": "text/plain",
          }),
          contexto,
        )
      ).status,
    ).toBe(400)
  })

  it("grava pelo RPC da sessão e retorna o pedido lido do banco", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await criar(
      req(
        `negocios/${ID}/pedidos`,
        "POST",
        JSON.stringify({
          descricao: " Limpar o ar-condicionado ",
          quando: " Nesta semana ",
          chave: CHAVE,
          user_id: "injetado",
          locality_id: "injetada",
          provider_user_id: "injetado",
        }),
      ),
      contexto,
    )
    expect(resposta.status).toBe(201)
    expect(mock.rpc).toHaveBeenCalledWith("create_service_request", {
      p_provider_id: ID,
      p_description: "Limpar o ar-condicionado",
      p_when_text: "Nesta semana",
      p_idempotency_key: CHAVE,
    })
    expect((await resposta.json()).pedido).toMatchObject({
      id: PEDIDO,
      descricao: "Limpar o ar-condicionado",
      situacao: "open",
      lado: "solicitante",
    })
    expect(mock.alcances).toContainEqual(`requester_user_id.eq.${USER},provider_user_id.eq.${USER}`)
  })

  // O teto de 5 pedidos abertos por par (ADR-20260923) e as recusas conhecidas
  // têm de sair do servidor como frase COM SAÍDA — o texto genérico faz a pessoa
  // reenviar o mesmo pedido recusado. A frase é a de lib/service-requests/
  // request-form.ts, a mesma que a ação web usava antes do RUN-177: aqui ela é
  // provada pela PORTA, que é o caminho vivo depois da troca.
  it.each([
    [
      "42501",
      403,
      "recusado",
      "Sua conta não pode enviar um pedido a este negócio. Seu texto continua aqui.",
    ],
    [
      "54000",
      429,
      "limite",
      "Você já tem cinco pedidos em aberto com este prestador. Feche ou cancele um para enviar outro.",
    ],
    ["22023", 400, "dados-invalidos", "Revise a descrição e o prazo do serviço."],
    ["P0002", 404, "negocio-nao-encontrado", "Este negócio não está disponível."],
    [
      "XX000",
      503,
      "escrita-indisponivel",
      "Não foi possível confirmar o pedido agora. Seu texto continua aqui — tente novamente.",
    ],
  ])(
    "traduz a recusa %s na frase com saída, sem eco do Postgres",
    async (codigo, status, erro, mensagem) => {
      autenticar(cliente({ erroRpc: codigo }))
      const resposta = await criar(req(`negocios/${ID}/pedidos`, "POST", corpo), contexto)
      expect(resposta.status).toBe(status)
      const dados = await resposta.json()
      expect(dados).toEqual({ erro, mensagem })
      expect(JSON.stringify(dados)).not.toContain("segredo")
    },
  )

  it.each([{ rpcSemId: true }, { pedido: null }])(
    "escrita sem confirmação não vira sucesso",
    async (opcoes) => {
      autenticar(cliente(opcoes))
      expect((await criar(req(`negocios/${ID}/pedidos`, "POST", corpo), contexto)).status).toBe(503)
    },
  )

  it("lista os pedidos dos dois lados, com o lado de quem lê", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await pedidos(req("pedidos?user_id=outro"))
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).pedidos[0]).toMatchObject({
      id: PEDIDO,
      negocioNome: "Climatiza",
      lado: "solicitante",
    })
    // O filtro é "sou solicitante OU sou o dono do negócio"; a RLS continua
    // sendo quem decide o que a sessão enxerga.
    expect(mock.alcances).toContainEqual(`requester_user_id.eq.${USER},provider_user_id.eq.${USER}`)
    expect(mock.filtros).not.toContainEqual({ tabela: "service_requests", coluna: "user_id" })
  })

  it("o dono do negócio vê o pedido recebido com o próprio lado", async () => {
    const mock = cliente({
      pedido: { ...linhaPedido, requester_user_id: "outro", provider_user_id: USER },
    })
    autenticar(mock)
    const resposta = await pedido(req(`pedidos/${PEDIDO}`), contextoPedido)
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).pedido.lado).toBe("dono")
  })

  it("detalhe do próprio pedido tem descrição e situação persistidas", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await pedido(req(`pedidos/${PEDIDO}`), contextoPedido)
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).pedido).toMatchObject({
      id: PEDIDO,
      situacao: "open",
      quando: "Nesta semana",
      lado: "solicitante",
    })
    expect(mock.filtros).toContainEqual({ tabela: "service_requests", coluna: "id", valor: PEDIDO })
    expect(mock.alcances).toContainEqual(`requester_user_id.eq.${USER},provider_user_id.eq.${USER}`)
  })

  it("pedido alheio ou inexistente é 404", async () => {
    autenticar(cliente({ pedido: null }))
    expect((await pedido(req(`pedidos/${PEDIDO}`), contextoPedido)).status).toBe(404)
  })

  it.each([
    ["negócios", () => listar(req("negocios")), "provider_profiles"],
    ["alcance", () => listar(req("negocios")), "communities"],
    ["cidade", () => listar(req("negocios")), "locality_memberships"],
    ["ficha", () => detalhe(req(`negocios/${ID}`), contexto), "provider_profiles"],
    ["catálogo", () => detalhe(req(`negocios/${ID}`), contexto), "provider_catalog_items"],
    ["foto", () => detalhe(req(`negocios/${ID}`), contexto), "provider_portfolio_photos"],
    ["meus pedidos", () => pedidos(req("pedidos")), "service_requests"],
    ["pedido", () => pedido(req(`pedidos/${PEDIDO}`), contextoPedido), "service_requests"],
    [
      "criação",
      () => criar(req(`negocios/${ID}/pedidos`, "POST", corpo), contexto),
      "provider_profiles",
    ],
  ] as const)(
    "%s falhando no banco é 503, nunca vazio ou erro cru",
    async (_nome, chamar, tabela) => {
      autenticar(cliente({ erroTabela: tabela }))
      const resposta = await chamar()
      expect(resposta.status).toBe(503)
      expect(await resposta.text()).not.toContain("segredo")
    },
  )

  it("falha ao assinar mídia não é uma ficha completa", async () => {
    autenticar(cliente({ comFoto: true, erroFoto: true }))
    expect((await detalhe(req(`negocios/${ID}`), contexto)).status).toBe(503)
  })

  it("a validação compartilhada normaliza só os campos do pedido", () => {
    expect(
      requestInputFromBody({ descricao: " Limpar ", quando: " ", chave: CHAVE, user_id: USER }),
    ).toEqual({ descricao: "Limpar", quando: null, chave: CHAVE, cep: null })
    // O CEP entra normalizado e a coordenada do corpo NÃO sobrevive (RUN-179).
    expect(requestInputFromBody({ descricao: "Limpar", cep: "69000-000", latitude: -3.1 })).toEqual(
      { descricao: "Limpar", quando: null, chave: null, cep: "69000000" },
    )
  })
})

describe("F07 — cancelar e encerrar o pedido", () => {
  const acao = (body: string, cabecalhos = headers) =>
    new NextRequest(`${BASE}/pedidos/${PEDIDO}`, {
      method: "PATCH",
      headers: cabecalhos,
      body,
    })

  beforeEach(() => {
    vi.clearAllMocks()
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
  })

  it("exige sessão e traduz indisponibilidade", async () => {
    expect((await acaoDoPedido(acao('{"acao":"cancelar"}'), contextoPedido)).status).toBe(401)
    resolver.mockResolvedValue({ estado: "indisponivel" } as never)
    expect((await acaoDoPedido(acao('{"acao":"cancelar"}'), contextoPedido)).status).toBe(503)
  })

  it.each([
    { ...headers, origin: "https://fora.example.invalid" },
    { ...headers, "x-bivaque-app": "errado" },
  ])("recusa escrita sem a porta correta antes do banco", async (cabecalhos) => {
    const mock = cliente()
    autenticar(mock)
    expect(
      (await acaoDoPedido(acao('{"acao":"cancelar"}', cabecalhos), contextoPedido)).status,
    ).toBe(403)
    expect(mock.from).not.toHaveBeenCalled()
  })

  it.each(["{}", "[]", '{"acao":"apagar"}', "{", '{"acao":1}'])(
    "recusa corpo inválido antes do banco (%s)",
    async (body) => {
      const mock = cliente()
      autenticar(mock)
      expect((await acaoDoPedido(acao(body), contextoPedido)).status).toBe(400)
      expect(mock.rpc).not.toHaveBeenCalled()
    },
  )

  it("cancelar chama o RPC do solicitante e devolve a situação relida", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await acaoDoPedido(acao('{"acao":"cancelar"}'), contextoPedido)
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).pedido).toMatchObject({
      id: PEDIDO,
      situacao: "cancelled",
      lado: "solicitante",
    })
    expect(mock.rpc).toHaveBeenCalledWith("cancel_service_request", { p_request_id: PEDIDO })
  })

  it("cancelar já cancelado é sucesso sem nova escrita", async () => {
    const mock = cliente({ pedido: { ...linhaPedido, status: "cancelled" } })
    autenticar(mock)
    expect((await acaoDoPedido(acao('{"acao":"cancelar"}'), contextoPedido)).status).toBe(200)
    expect(escritas(mock)).toHaveLength(0)
  })

  it("cancelar pedido encerrado é 409, sem RPC", async () => {
    const mock = cliente({ pedido: { ...linhaPedido, status: "closed" } })
    autenticar(mock)
    const resposta = await acaoDoPedido(acao('{"acao":"cancelar"}'), contextoPedido)
    expect(resposta.status).toBe(409)
    expect(escritas(mock)).toHaveLength(0)
  })

  it("o dono não cancela o pedido que recebeu", async () => {
    const mock = cliente({
      pedido: { ...linhaPedido, requester_user_id: "outro", provider_user_id: USER },
    })
    autenticar(mock)
    const resposta = await acaoDoPedido(acao('{"acao":"cancelar"}'), contextoPedido)
    expect(resposta.status).toBe(403)
    expect(escritas(mock)).toHaveLength(0)
  })

  it("encerrar é dos dois lados: o dono chama o RPC de encerramento", async () => {
    const mock = cliente({
      pedido: { ...linhaPedido, requester_user_id: "outro", provider_user_id: USER },
    })
    autenticar(mock)
    const resposta = await acaoDoPedido(acao('{"acao":"encerrar"}'), contextoPedido)
    expect(resposta.status).toBe(200)
    expect((await resposta.json()).pedido).toMatchObject({ lado: "dono", situacao: "closed" })
    expect(mock.rpc).toHaveBeenCalledWith("close_service_request", { p_request_id: PEDIDO })
  })

  it("encerrar já encerrado é idempotente e não reescreve", async () => {
    const mock = cliente({ pedido: { ...linhaPedido, status: "closed" } })
    autenticar(mock)
    expect((await acaoDoPedido(acao('{"acao":"encerrar"}'), contextoPedido)).status).toBe(200)
    expect(escritas(mock)).toHaveLength(0)
  })

  it("encerrar pedido cancelado é 409", async () => {
    const mock = cliente({ pedido: { ...linhaPedido, status: "cancelled" } })
    autenticar(mock)
    expect((await acaoDoPedido(acao('{"acao":"encerrar"}'), contextoPedido)).status).toBe(409)
    expect(escritas(mock)).toHaveLength(0)
  })

  it.each([
    ["42501", 403],
    ["22023", 409],
    ["P0002", 404],
    ["XX000", 503],
  ])("traduz recusa %s sem eco do Postgres", async (codigo, status) => {
    autenticar(cliente({ erroRpc: codigo }))
    const resposta = await acaoDoPedido(acao('{"acao":"encerrar"}'), contextoPedido)
    expect(resposta.status).toBe(status)
    expect(await resposta.text()).not.toContain("segredo")
  })

  it("pedido alheio ou inexistente é 404", async () => {
    const mock = cliente({ pedido: null })
    autenticar(mock)
    expect((await acaoDoPedido(acao('{"acao":"encerrar"}'), contextoPedido)).status).toBe(404)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("id inválido é 404 sem consulta", async () => {
    const mock = cliente()
    autenticar(mock)
    expect(
      (
        await acaoDoPedido(acao('{"acao":"encerrar"}'), {
          params: Promise.resolve({ id: "invalido" }),
        })
      ).status,
    ).toBe(404)
    expect(mock.from).not.toHaveBeenCalled()
  })
})

describe("F07 — cursores e identificadores", () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([
    [
      "ficha",
      () => detalhe(req("negocios/invalido"), { params: Promise.resolve({ id: "invalido" }) }),
    ],
    [
      "criação",
      () =>
        criar(req("negocios/invalido/pedidos", "POST", corpo), {
          params: Promise.resolve({ id: "invalido" }),
        }),
    ],
    [
      "pedido",
      () => pedido(req("pedidos/invalido"), { params: Promise.resolve({ id: "invalido" }) }),
    ],
  ] as const)("%s com id inválido é 404 sem consulta", async (_nome, chamar) => {
    const mock = cliente()
    autenticar(mock)
    expect((await chamar()).status).toBe(404)
    expect(mock.from).not.toHaveBeenCalled()
  })

  it("continua a lista de negócios sem truncar silenciosamente", async () => {
    const mock = cliente({ negocios: Array.from({ length: 21 }, () => negocio) })
    autenticar(mock)
    const resposta = await listar(req("negocios"))
    const cursor = (await resposta.json()).proximo as string
    expect(Buffer.from(cursor, "base64url").toString("utf8")).toBe(ID)
    await listar(req(`negocios?depois=${cursor}`))
    expect(mock.cursores).toContainEqual({ tabela: "provider_profiles", coluna: "id", valor: ID })
  })

  it("continua os pedidos com o cursor devolvido", async () => {
    const mock = cliente({ pedidos: Array.from({ length: 20 }, () => linhaPedido) })
    autenticar(mock)
    const resposta = await pedidos(req("pedidos"))
    expect((await resposta.json()).proximo).toBe(PEDIDO)
    await pedidos(req(`pedidos?depois=${PEDIDO}`))
    expect(mock.cursores).toContainEqual({
      tabela: "service_requests",
      coluna: "id",
      valor: PEDIDO,
    })
  })

  it("recusa cursor de pedidos inválido antes da consulta", async () => {
    const mock = cliente()
    autenticar(mock)
    expect((await pedidos(req("pedidos?depois=injetado"))).status).toBe(400)
    expect(mock.from).not.toHaveBeenCalled()
  })

  it("uma lista de pedidos vazia tem confirmação do banco", async () => {
    autenticar(cliente({ pedidos: [] }))
    const resposta = await pedidos(req("pedidos"))
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({ pedidos: [], proximo: null })
  })
})

describe("V1-005 — a listagem tira o negócio oculto por relato de segurança", () => {
  const OCULTO = "10000000-0000-4000-8000-0000000000aa"
  const OUTRO_OCULTO = "10000000-0000-4000-8000-0000000000ab"
  beforeEach(() => vi.clearAllMocks())

  it("exclui da consulta os ids que o banco manda ocultar", async () => {
    const mock = cliente({ ocultos: [OCULTO, OUTRO_OCULTO] })
    autenticar(mock)
    const resposta = await listar(req("negocios"))
    expect(resposta.status).toBe(200)
    expect(mock.rpc).toHaveBeenCalledWith("hidden_provider_ids")
    expect(mock.exclusoes).toContainEqual({
      tabela: "provider_profiles",
      coluna: "id",
      operador: "in",
      valor: `(${OCULTO},${OUTRO_OCULTO})`,
    })
  })

  it("sem negócio oculto a consulta não ganha filtro", async () => {
    const mock = cliente({ ocultos: [] })
    autenticar(mock)
    expect((await listar(req("negocios"))).status).toBe(200)
    expect(mock.exclusoes).toEqual([])
  })

  it("um valor que não é uuid vindo da leitura nunca entra no filtro", async () => {
    const mock = cliente({ ocultos: [OCULTO, "x),id.neq.(y"] })
    autenticar(mock)
    expect((await listar(req("negocios"))).status).toBe(200)
    // Duas consultas, a lista e a contagem com fotos, com o mesmo filtro limpo.
    const filtroLimpo = {
      tabela: "provider_profiles",
      coluna: "id",
      operador: "in",
      valor: `(${OCULTO})`,
    }
    expect(mock.exclusoes).toEqual([filtroLimpo, filtroLimpo])
  })

  it("acima de 200 ocultos só os 200 mais recentes vão na URL, e a métrica não leva dado pessoal", async () => {
    const todos = Array.from(
      { length: 205 },
      (_, indice) => `10000000-0000-4000-8000-${String(indice).padStart(12, "0")}`,
    )
    const aviso = vi.spyOn(log, "warn").mockImplementation(() => undefined)
    const mock = cliente({ ocultos: todos })
    autenticar(mock)
    expect((await listar(req("negocios"))).status).toBe(200)
    const filtro = mock.exclusoes.find((item) => item.operador === "in")
    expect(filtro?.valor).toBe(`(${todos.slice(0, 200).join(",")})`)
    expect(filtro?.valor).not.toContain(todos[200] as string)
    expect(aviso).toHaveBeenCalledWith("app negocios: hidden ids capped", { total: 205, cap: 200 })
    aviso.mockRestore()
  })

  it("com 200 ou menos ocultos não há corte nem métrica", async () => {
    const aviso = vi.spyOn(log, "warn").mockImplementation(() => undefined)
    const mock = cliente({ ocultos: [OCULTO] })
    autenticar(mock)
    expect((await listar(req("negocios"))).status).toBe(200)
    expect(aviso).not.toHaveBeenCalled()
    aviso.mockRestore()
  })

  it("falha ao ler os ocultos é 503: nunca devolve a lista sem o filtro", async () => {
    const mock = cliente({ erroOcultos: true })
    autenticar(mock)
    const resposta = await listar(req("negocios"))
    expect(resposta.status).toBe(503)
    expect(await resposta.json()).toEqual({ erro: "leitura-indisponivel" })
  })

  it("o relato de segurança não vira rastro na resposta: só a lista", async () => {
    const mock = cliente({ ocultos: [OCULTO] })
    autenticar(mock)
    const corpo = await (await listar(req("negocios"))).json()
    expect(Object.keys(corpo).sort()).toEqual([
      "categorias",
      "cidade",
      "comFotos",
      "negocios",
      "proximo",
    ])
    expect(JSON.stringify(corpo)).not.toContain(OCULTO)
  })
})

it("conta a página inteira de negócios com uma RPC e mantém zeros legítimos", async () => {
  const outro = "10000000-0000-4000-8000-000000000099"
  const mock = cliente({ negocios: [negocio, { ...negocio, id: outro }] })
  autenticar(mock)
  const resposta = await listar(req("negocios"))
  expect(resposta.status).toBe(200)
  expect((await resposta.json()).negocios.map((n: { indicacoes: number }) => n.indicacoes)).toEqual(
    [7, 0],
  )
  expect(mock.rpc.mock.calls.filter(([nome]) => nome === "count_provider_referrals")).toEqual([
    ["count_provider_referrals", { p_provider_ids: [ID, outro] }],
  ])
})

it("lista e detalhe falham fechados antes da migration de indicações", async () => {
  autenticar(cliente({ erroIndicacoes: true }))
  for (const resposta of [
    await listar(req("negocios")),
    await detalhe(req(`negocios/${ID}`), contexto),
  ]) {
    expect(resposta.status).toBe(503)
    expect(await resposta.json()).toEqual({ erro: "leitura-indisponivel" })
  }
})
