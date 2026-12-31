import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

// V1-003 — horário, bairros atendidos e preço de referência da ficha do PRÓPRIO negócio.
// O cliente de serviço (`service_role`) nunca pode ser pedido por estas rotas: o mock do
// `createServerClient` falha o teste se alguma delas o usar.
vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))
vi.mock("web/lib/supabase/server", () => ({
  createServerClient: () => {
    throw new Error("service_role não é permitido nestas rotas")
  },
}))

import {
  PATCH as editarItem,
  OPTIONS as opcoesDoItem,
} from "web/app/api/app/negocio/catalogo/[id]/route"
import { POST as publicar } from "web/app/api/app/negocio/catalogo/route"
import {
  PATCH as gravar,
  OPTIONS as opcoesDosDetalhes,
} from "web/app/api/app/negocio/detalhes/route"
import { GET as ler } from "web/app/api/app/negocio/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)
const BASE = "http://localhost:3000/api/app"
const FICHA = "10000000-0000-4000-8000-000000000001"
const ITEM = "10000000-0000-4000-8000-000000000002"
const USER = "10000000-0000-4000-8000-000000000010"
const headers = {
  origin: "http://localhost:3000",
  "x-bivaque-app": "bivaque-spa",
  "content-type": "application/json",
}

type Opcoes = {
  semFicha?: boolean
  erroRpc?: string
  mensagemErro?: string
  erroTabela?: string
  linhaAusente?: boolean
}

function cliente(opcoes: Opcoes = {}) {
  const gravacoes: { tabela: string; metodo: string; valores?: unknown }[] = []
  const rpc = vi.fn(async (_nome: string, _args: unknown) =>
    opcoes.erroRpc
      ? {
          data: null,
          error: { code: opcoes.erroRpc, message: opcoes.mensagemErro ?? "segredo do Postgres" },
        }
      : { data: null, error: null },
  )
  const from = vi.fn((tabela: string) => {
    const devolver = (unico: boolean) => {
      if (opcoes.erroTabela === tabela)
        return { data: null, error: { code: "XX000", message: "segredo do Postgres" } }
      if (tabela === "provider_profiles") {
        if (!unico) return { data: [], error: null }
        // A ficha do dono (id,display_name,…) e os detalhes (opening_hours,…) vêm da mesma tabela.
        return {
          data: opcoes.semFicha
            ? null
            : {
                id: FICHA,
                display_name: "Marmitas da Ju",
                category: "alimentacao",
                bio: null,
                opening_hours: "Seg a sex, 8h às 18h",
                neighborhoods_served: ["Centro", "Flores"],
              },
          error: null,
        }
      }
      if (tabela === "provider_catalog_items")
        return {
          data: unico
            ? opcoes.linhaAusente
              ? null
              : { id: ITEM }
            : [
                { id: ITEM, title: "Marmita", description: null, price_cents: 2590 },
                {
                  id: "10000000-0000-4000-8000-000000000003",
                  title: "Doce",
                  description: null,
                  price_cents: null,
                },
              ],
          error: null,
          count: 2,
        }
      if (tabela === "provider_portfolio_photos") return { data: [], error: null }
      if (tabela === "provider_accounts") return { data: null, error: null }
      throw new Error(`Tabela inesperada: ${tabela}`)
    }
    const consulta: Record<string, unknown> = {}
    for (const metodo of ["select", "order", "limit", "eq", "is"]) consulta[metodo] = () => consulta
    consulta["insert"] = (valores: unknown) => {
      gravacoes.push({ tabela, metodo: "insert", valores })
      return consulta
    }
    consulta["update"] = (valores: unknown) => {
      gravacoes.push({ tabela, metodo: "update", valores })
      return consulta
    }
    consulta["maybeSingle"] = async () => devolver(true)
    // biome-ignore lint/suspicious/noThenProperty: o builder PostgREST é awaitable
    Object.defineProperty(consulta, "then", {
      value: (resolve: (valor: unknown) => unknown) => Promise.resolve(resolve(devolver(false))),
    })
    return consulta
  })
  return { client: { from, rpc, storage: { from: () => ({}) } } as never, from, rpc, gravacoes }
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

function req(caminho: string, metodo = "GET", body?: string, cabecalhos: HeadersInit = headers) {
  return new NextRequest(`${BASE}/${caminho}`, {
    method: metodo,
    headers: cabecalhos,
    ...(body === undefined ? {} : { body }),
  })
}
const contexto = (id: string) => ({ params: Promise.resolve({ id }) })
const detalhes = JSON.stringify({ horario: "Seg a sex, 8h às 18h", bairros: ["Centro", "Flores"] })

beforeEach(() => vi.clearAllMocks())

describe("V1-003 — detalhes da ficha: sessão, porta e corpo", () => {
  it("sem sessão é 401 e não toca o banco", async () => {
    resolver.mockResolvedValue({
      estado: "recusada",
      sessao: { estado: "recusada", motivo: "sem-credencial" },
    } as never)
    expect((await gravar(req("negocio/detalhes", "PATCH", detalhes))).status).toBe(401)
  })

  it("preflight aceita só a origem permitida", () => {
    expect(opcoesDosDetalhes(req("negocio/detalhes", "OPTIONS")).status).toBe(204)
    expect(
      opcoesDosDetalhes(
        req("negocio/detalhes", "OPTIONS", undefined, {
          ...headers,
          origin: "https://fora.example.invalid",
        }),
      ).status,
    ).toBe(403)
  })

  it.each([
    { ...headers, origin: "https://fora.example.invalid" },
    { ...headers, "x-bivaque-app": "errado" },
    { "content-type": "application/json", origin: headers.origin },
  ])("recusa escrita sem a porta correta antes do banco", async (cabecalhos) => {
    const mock = cliente()
    autenticar(mock)
    expect((await gravar(req("negocio/detalhes", "PATCH", detalhes, cabecalhos))).status).toBe(403)
    expect(mock.from).not.toHaveBeenCalled()
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it.each([
    "{}",
    "[]",
    "{",
    JSON.stringify({ horario: 7, bairros: [] }),
    JSON.stringify({ horario: "a".repeat(241), bairros: [] }),
    JSON.stringify({ horario: null, bairros: "Centro" }),
    JSON.stringify({ horario: null, bairros: [3] }),
    JSON.stringify({ horario: null, bairros: ["x"] }),
    JSON.stringify({ horario: null, bairros: ["b".repeat(61)] }),
    JSON.stringify({
      horario: null,
      bairros: Array.from({ length: 21 }, (_, i) => `Bairro ${i}`),
    }),
  ])("recusa corpo inválido antes do banco (%s)", async (body) => {
    const mock = cliente()
    autenticar(mock)
    expect((await gravar(req("negocio/detalhes", "PATCH", body))).status).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it("exige JSON na escrita", async () => {
    const mock = cliente()
    autenticar(mock)
    expect(
      (
        await gravar(
          req("negocio/detalhes", "PATCH", detalhes, { ...headers, "content-type": "text/plain" }),
        )
      ).status,
    ).toBe(400)
  })
})

describe("V1-003 — detalhes da ficha: gravação", () => {
  it("grava pela RPC da sessão com o id da ficha do BANCO, não do corpo", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await gravar(
      req(
        "negocio/detalhes",
        "PATCH",
        JSON.stringify({
          ...JSON.parse(detalhes),
          id: "10000000-0000-4000-8000-0000000000ff",
          providerId: "10000000-0000-4000-8000-0000000000ff",
        }),
      ),
    )
    expect(resposta.status).toBe(200)
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rpc).toHaveBeenCalledWith("set_business_page_details", {
      p_provider_id: FICHA,
      p_opening_hours: "Seg a sex, 8h às 18h",
      p_neighborhoods: ["Centro", "Flores"],
    })
    expect((await resposta.json()).detalhes).toEqual({
      horario: "Seg a sex, 8h às 18h",
      semana: null,
      bairros: ["Centro", "Flores"],
    })
  })

  it("horário em branco vira nulo e bairros repetidos viram um só", async () => {
    const mock = cliente()
    autenticar(mock)
    await gravar(
      req(
        "negocio/detalhes",
        "PATCH",
        JSON.stringify({ horario: "   ", bairros: [" Centro ", "centro", "", "Flores  Novas"] }),
      ),
    )
    expect(mock.rpc).toHaveBeenCalledWith("set_business_page_details", {
      p_provider_id: FICHA,
      p_opening_hours: null,
      p_neighborhoods: ["Centro", "centro", "Flores Novas"],
    })
  })

  it("grava os dias e as horas depois do resto, e recusa faixa torta sem gravar nada", async () => {
    const mock = cliente()
    autenticar(mock)
    const enviar = (semana: unknown) =>
      gravar(
        req(
          "negocio/detalhes",
          "PATCH",
          JSON.stringify({ horario: "8h às 18h", bairros: [], semana }),
        ),
      )
    expect((await enviar({ "1": [[60, 60]] })).status).toBe(400)
    expect(mock.rpc).not.toHaveBeenCalled()
    expect((await enviar({ "1": [[480, 1080]] })).status).toBe(200)
    expect(mock.rpc).toHaveBeenLastCalledWith("set_provider_weekly_hours", {
      p_provider_id: FICHA,
      p_hours: { 1: [[480, 1080]] },
    })
  })

  it("quem não tem ficha recebe 404 sem chamar a RPC", async () => {
    const mock = cliente({ semFicha: true })
    autenticar(mock)
    expect((await gravar(req("negocio/detalhes", "PATCH", detalhes))).status).toBe(404)
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it.each([
    ["42501", 403],
    ["22023", 400],
    ["XX000", 503],
  ])("traduz a recusa %s da RPC sem eco do Postgres", async (codigo, status) => {
    const mock = cliente({ erroRpc: codigo })
    autenticar(mock)
    const resposta = await gravar(req("negocio/detalhes", "PATCH", detalhes))
    expect(resposta.status).toBe(status)
    expect(await resposta.text()).not.toContain("segredo")
  })

  it("falha ao reler os detalhes é 503, nunca sucesso com dado velho", async () => {
    const mock = cliente({ erroTabela: "provider_profiles" })
    autenticar(mock)
    expect((await gravar(req("negocio/detalhes", "PATCH", detalhes))).status).toBe(503)
  })
})

describe("V1-003 — a leitura do próprio negócio traz horário, bairros e preço", () => {
  it("devolve horário, bairros e o preço em centavos (nulo é sob consulta)", async () => {
    autenticar(cliente())
    const dados = await (await ler(req("negocio"))).json()
    expect(dados.negocio.horario).toBe("Seg a sex, 8h às 18h")
    expect(dados.negocio.bairros).toEqual(["Centro", "Flores"])
    expect(
      dados.negocio.servicos.map((item: { precoCentavos: number | null }) => item.precoCentavos),
    ).toEqual([2590, null])
  })
})

describe("V1-003 — preço de referência no catálogo", () => {
  it("publica o item com o preço em centavos", async () => {
    const mock = cliente()
    autenticar(mock)
    const resposta = await publicar(
      req("negocio/catalogo", "POST", JSON.stringify({ titulo: "Marmita", precoCentavos: 2590 })),
    )
    expect(resposta.status).toBe(201)
    expect(mock.gravacoes).toContainEqual({
      tabela: "provider_catalog_items",
      metodo: "insert",
      valores: {
        provider_id: FICHA,
        title: "Marmita",
        description: null,
        price_cents: 2590,
        position: 2,
      },
    })
  })

  it("sem preço grava nulo, e preço zero é zero (gratuito), não ausência", async () => {
    const mock = cliente()
    autenticar(mock)
    await publicar(req("negocio/catalogo", "POST", JSON.stringify({ titulo: "Orçamento" })))
    await publicar(
      req("negocio/catalogo", "POST", JSON.stringify({ titulo: "Visita", precoCentavos: 0 })),
    )
    const precos = mock.gravacoes.map(
      (g) => (g.valores as { price_cents: number | null }).price_cents,
    )
    expect(precos).toEqual([null, 0])
  })

  it.each([-1, 1.5, "25,90", 100_000_001, true])(
    "recusa preço inválido (%s) antes do banco",
    async (preco) => {
      const mock = cliente()
      autenticar(mock)
      const corpo = JSON.stringify({ titulo: "Marmita", precoCentavos: preco })
      expect((await publicar(req("negocio/catalogo", "POST", corpo))).status).toBe(400)
      expect(mock.gravacoes).toHaveLength(0)
    },
  )

  it("edita só o preço, e nulo apaga o preço", async () => {
    const mock = cliente()
    autenticar(mock)
    const mudar = (precoCentavos: number | null) =>
      editarItem(
        req("negocio/catalogo/x", "PATCH", JSON.stringify({ precoCentavos })),
        contexto(ITEM),
      )
    expect((await mudar(3000)).status).toBe(200)
    expect((await mudar(null)).status).toBe(200)
    expect(mock.gravacoes.map((g) => g.valores)).toEqual([
      { price_cents: 3000 },
      { price_cents: null },
    ])
  })

  it("preço inválido na edição é 400 sem gravar; item de outra ficha é 404", async () => {
    const mock = cliente()
    autenticar(mock)
    expect(
      (
        await editarItem(
          req("negocio/catalogo/x", "PATCH", JSON.stringify({ precoCentavos: -5 })),
          contexto(ITEM),
        )
      ).status,
    ).toBe(400)
    expect(mock.gravacoes).toHaveLength(0)

    const outra = cliente({ linhaAusente: true })
    autenticar(outra)
    expect(
      (
        await editarItem(
          req("negocio/catalogo/x", "PATCH", JSON.stringify({ precoCentavos: 10 })),
          contexto(ITEM),
        )
      ).status,
    ).toBe(404)
  })

  it("preflight do item aceita só a origem permitida", () => {
    expect(opcoesDoItem(req("negocio/catalogo/x", "OPTIONS")).status).toBe(204)
  })
})

it.each(["level_two_required", "outra recusa"])(
  "detalhes distingue 42501: %s",
  async (mensagemErro) => {
    autenticar(cliente({ erroRpc: "42501", mensagemErro }))
    const resposta = await gravar(req("negocio/detalhes", "PATCH", detalhes))
    expect(resposta.status).toBe(403)
    if (mensagemErro === "level_two_required")
      expect(await resposta.json()).toEqual({
        erro: "nivel-dois-necessario",
        motivo: "Confirme com seu e-mail funcional ou um documento para usar esta parte.",
        caminhos: ["email-funcional", "documento"],
      })
    else expect((await resposta.json()).erro).not.toBe("nivel-dois-necessario")
  },
)
