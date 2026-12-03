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
  owner_user_id: "outro",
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
  negocio?: typeof negocio | null
  negocios?: (typeof negocio)[]
  pedido?: typeof linhaPedido | null
  pedidos?: (typeof linhaPedido)[]
  erroTabela?: string
  erroRpc?: string
  rpcSemId?: boolean
  erroFoto?: boolean
  comFoto?: boolean
  // V1-004: a ficha indicada (aceita pelo próprio profissional), lida da tabela da cidade.
  indicado?: { id: string; display_name: string; category: string } | null
  indicados?: { id: string; display_name: string; category: string }[]
  // V1-004: a ficha indicada é da conta que aceitou (para "Retirar minha ficha").
  minha?: boolean
}

function cliente(opcoes: Opcoes = {}) {
  const filtros: { tabela: string; coluna: string; valor: unknown }[] = []
  const alcances: string[] = []
  const cursores: { tabela: string; coluna: string; valor: unknown }[] = []
  const selecoes: { tabela: string; campos: string }[] = []
  const ordens: { tabela: string; coluna: string }[] = []
  const limites: { tabela: string; quantos: number }[] = []
  // O banco muda de estado quando a RPC de cancelar/encerrar roda: a rota relê
  // o pedido depois da ação, e o mock precisa devolver a situação nova.
  let situacaoAposAcao: string | null = null
  const rpc = vi.fn(async (nome: string) => {
    // RUN-179: a distância é calculada por linha pelo banco, do ponto de vista
    // de quem lê. Sem origem no perfil, o banco responde null.
    if (nome === "service_request_distance") return { data: null, error: null }
    if (nome === "get_indicated_business_contact")
      return {
        data: [{ contact_phone: "+5592955550001", is_mine: opcoes.minha === true }],
        error: null,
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
      if (tabela === "communities") return { data: [{ id: COMUNIDADE }], error: null }
      if (tabela === "indicated_businesses")
        return {
          data: unico ? (opcoes.indicado ?? null) : (opcoes.indicados ?? []),
          error: null,
        }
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
          data: opcoes.comFoto ? [{ photo_path: "privado/foto.jpg", caption: "Trabalho" }] : [],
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
    query["gt"] = (coluna: string, valor: unknown) => {
      cursores.push({ tabela, coluna, valor })
      return query
    }
    query["order"] = (coluna: string) => {
      ordens.push({ tabela, coluna })
      return query
    }
    query["limit"] = (quantos: number) => {
      limites.push({ tabela, quantos })
      return query
    }
    query["range"] = () => query
    query["maybeSingle"] = async () => resposta(true)
    // biome-ignore lint/suspicious/noThenProperty: o builder PostgREST é awaitable
    Object.defineProperty(query, "then", {
      value: (resolve: (valor: unknown) => unknown) => Promise.resolve(resolve(resposta())),
    })
    return query
  })
  return {
    client: { from, rpc, storage: { from: () => ({ createSignedUrl: assinar }) } } as never,
    from,
    filtros,
    alcances,
    cursores,
    selecoes,
    ordens,
    limites,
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
      foto: "https://midia.example.invalid/assinada",
    })
    expect(mock.assinar).toHaveBeenCalledWith("privado/foto.jpg", 300)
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
    const mock = cliente({ negocios: Array.from({ length: 20 }, () => negocio) })
    autenticar(mock)
    const resposta = await listar(req("negocios"))
    expect((await resposta.json()).proximo).toBe(ID)
    await listar(req(`negocios?depois=${ID}`))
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

describe("V1-004 — fichas indicadas na lista e na ficha", () => {
  const INDICADO = "10000000-0000-4000-8000-000000000070"
  const indicado = { id: INDICADO, display_name: "Davi Marceneiro", category: "casa_e_reformas" }

  it("a primeira página traz as fichas indicadas da cidade, sem telefone nem dono", async () => {
    const mock = cliente({ indicados: [indicado] })
    autenticar(mock)
    const corpo = await (await listar(req("negocios"))).json()
    expect(corpo.indicados).toEqual([
      {
        id: INDICADO,
        nome: "Davi Marceneiro",
        categoria: "casa_e_reformas",
        categoriaNome: "Casa e reformas",
        descricao: null,
      },
    ])
    expect(JSON.stringify(corpo)).not.toContain("5592955550001")
    // Só id, nome e categoria são pedidos ao banco: o telefone não tem grant de coluna.
    const pedidas = mock.selecoes.filter((linha) => linha.tabela === "indicated_businesses")
    expect(pedidas).toEqual([
      { tabela: "indicated_businesses", campos: "id,display_name,category" },
    ])
    expect(mock.filtros).toContainEqual({
      tabela: "indicated_businesses",
      coluna: "locality_id",
      valor: CIDADE,
    })
  })

  it("as páginas seguintes não repetem as indicadas", async () => {
    const mock = cliente({ indicados: [indicado] })
    autenticar(mock)
    const corpo = await (await listar(req(`negocios?depois=${ID}`))).json()
    expect(corpo.indicados).toEqual([])
    expect(mock.from).not.toHaveBeenCalledWith("indicated_businesses")
  })

  it("o filtro de categoria vale também para as indicadas", async () => {
    const mock = cliente({ indicados: [] })
    autenticar(mock)
    await listar(req("negocios?categoria=pets"))
    expect(mock.filtros).toContainEqual({
      tabela: "indicated_businesses",
      coluna: "category",
      valor: "pets",
    })
  })

  it("falha ao ler as indicadas é 503, nunca lista vazia", async () => {
    autenticar(cliente({ erroTabela: "indicated_businesses" }))
    expect((await listar(req("negocios"))).status).toBe(503)
  })

  it("a ficha indicada sai sem pedido, serviço, nota nem dono, e com o telefone pela RPC", async () => {
    const mock = cliente({ negocio: null, indicado })
    autenticar(mock)
    const resposta = await detalhe(req(`negocios/${INDICADO}`), {
      params: Promise.resolve({ id: INDICADO }),
    })
    expect(resposta.status).toBe(200)
    const { negocio: ficha } = await resposta.json()
    expect(ficha).toMatchObject({
      id: INDICADO,
      nome: "Davi Marceneiro",
      cidade: "Manaus",
      indicado: true,
      telefone: "+5592955550001",
      minha: false,
      podePedir: false,
      servicos: [],
      horario: null,
      bairros: [],
    })
    expect(JSON.stringify(ficha)).not.toContain("owner")
    expect(mock.rpc).toHaveBeenCalledWith("get_indicated_business_contact", {
      p_business_id: INDICADO,
    })
  })

  it("id que não é de negócio nem de ficha indicada é 404, sem telefone consultado", async () => {
    const mock = cliente({ negocio: null, indicado: null })
    autenticar(mock)
    const resposta = await detalhe(req(`negocios/${INDICADO}`), {
      params: Promise.resolve({ id: INDICADO }),
    })
    expect(resposta.status).toBe(404)
    expect(mock.rpc).not.toHaveBeenCalledWith("get_indicated_business_contact", expect.anything())
  })

  it("o negócio com dono continua sem telefone e marcado como não indicado", async () => {
    autenticar(cliente())
    const { negocio: ficha } = await (await detalhe(req(`negocios/${ID}`), contexto)).json()
    expect(ficha.indicado).toBe(false)
    expect(ficha.telefone).toBeNull()
  })

  it("só a conta que aceitou vê a ficha como sua (minha), e o dono do negócio comum também", async () => {
    autenticar(cliente({ negocio: null, indicado, minha: true }))
    const dela = await (
      await detalhe(req(`negocios/${INDICADO}`), { params: Promise.resolve({ id: INDICADO }) })
    ).json()
    expect(dela.negocio.minha).toBe(true)
    autenticar(cliente({ negocio: null, indicado, minha: false }))
    const alheia = await (
      await detalhe(req(`negocios/${INDICADO}`), { params: Promise.resolve({ id: INDICADO }) })
    ).json()
    expect(alheia.negocio.minha).toBe(false)
    autenticar(cliente())
    const comum = await (await detalhe(req(`negocios/${ID}`), contexto)).json()
    expect(comum.negocio.minha).toBe(false)
  })

  it("as indicadas têm paginação própria: 21 linhas viram 20 e o cursor é o id da vigésima", async () => {
    const muitas = Array.from({ length: 21 }, (_, i) => ({
      id: `10000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`,
      display_name: `Ficha ${i}`,
      category: "pets",
    }))
    const mock = cliente({ indicados: muitas })
    autenticar(mock)
    const corpo = await (await listar(req("negocios"))).json()
    expect(corpo.indicados).toHaveLength(20)
    expect(corpo.proximoIndicado).toBe(muitas[19]?.id)
    expect(mock.limites).toContainEqual({ tabela: "indicated_businesses", quantos: 21 })
    expect(mock.ordens).toContainEqual({ tabela: "indicated_businesses", coluna: "id" })
  })

  it("sem mais páginas o cursor das indicadas é nulo", async () => {
    autenticar(cliente({ indicados: [indicado] }))
    expect((await (await listar(req("negocios"))).json()).proximoIndicado).toBeNull()
  })

  it("indicadosDepois traz só as indicadas e não repete os negócios", async () => {
    const mock = cliente({ indicados: [indicado] })
    autenticar(mock)
    const corpo = await (await listar(req(`negocios?indicadosDepois=${INDICADO}`))).json()
    expect(corpo.negocios).toEqual([])
    expect(corpo.proximo).toBeNull()
    expect(corpo.indicados).toHaveLength(1)
    expect(mock.from).not.toHaveBeenCalledWith("provider_profiles")
    expect(mock.cursores).toContainEqual({
      tabela: "indicated_businesses",
      coluna: "id",
      valor: INDICADO,
    })
  })

  it("indicadosDepois que não é UUID é 400", async () => {
    autenticar(cliente())
    expect((await listar(req("negocios?indicadosDepois=abc"))).status).toBe(400)
  })
})
