import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { GET, OPTIONS, PUT } from "web/app/api/app/voce/afiliacao/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

// Força Armada e OM no app (F10 / RUN-170, decisão do dono de 25/12/2026:
// "Duas chaves, no perfil"). O que este teste guarda:
//
//   1. As duas chaves de exibição (Força, OM) nascem desligadas; omitir a
//      visibilidade no PUT nunca liga nada e preserva o estado da linha quando
//      ela já existe;
//   2. A visibilidade é independente por campo (ligar só a Força não liga a
//      OM, e vice-versa), e a GET devolve esse estado;
//   3. limpar o campo apaga a linha (D3), que é o único "remover" que existe;
//   4. a regra de valor é a compartilhada (`web/lib/profile/affiliation.ts`):
//      enum fechado, OM de até 80 com varredura de CPF e CEP;
//   5. a posse é do banco: a leitura não filtra dono nesta camada, e o
//      `user_id` gravado é o da sessão.

const PESSOA = "20000000-0000-4000-8000-000000000001"
const ORIGEM = "http://localhost:3200"
const URL_DA_ROTA = "http://localhost:3000/api/app/voce/afiliacao"

type LinhaDoBanco = { field: string; value: string; is_visible: boolean }

type Opcoes = {
  /** Linhas que a RLS devolve para o dono. */
  linhas?: readonly { field: string; value: string; is_visible?: boolean }[]
  /** Erro do banco na leitura. */
  erroNaLeitura?: { code: string; message: string }
  /** Erro do banco na escrita (upsert ou delete). */
  erroNaEscrita?: { code: string; message: string }
}

function cliente(opcoes: Opcoes = {}) {
  const estado = new Map<string, LinhaDoBanco>()
  for (const linha of opcoes.linhas ?? []) {
    estado.set(`${PESSOA}:${linha.field}`, {
      field: linha.field,
      value: linha.value,
      is_visible: linha.is_visible === true,
    })
  }
  const upserts: Record<string, unknown>[][] = []
  const apagados: { campos: string[]; user_id: string | null }[] = []

  const from = vi.fn((tabela: string) => {
    if (tabela !== "profile_affiliations") throw new Error(`tabela inesperada: ${tabela}`)
    const q: Record<string, unknown> = {}
    let filtroUserId: string | null = null
    q["select"] = () => q
    q["eq"] = (coluna: string, valor: string) => {
      if (coluna === "user_id") filtroUserId = valor
      return q
    }
    q["in"] = (_coluna: string, valores: string[]) => {
      apagados.push({ campos: valores, user_id: filtroUserId })
      if (opcoes.erroNaEscrita === undefined) {
        for (const campo of valores) estado.delete(`${filtroUserId}:${campo}`)
      }
      return Promise.resolve({ error: opcoes.erroNaEscrita ?? null })
    }
    q["upsert"] = (linhas: Record<string, unknown>[]) => {
      upserts.push(linhas)
      if (opcoes.erroNaEscrita === undefined) {
        for (const linha of linhas) {
          estado.set(`${String(linha["user_id"])}:${String(linha["field"])}`, {
            field: String(linha["field"]),
            value: String(linha["value"]),
            is_visible: linha["is_visible"] === true,
          })
        }
      }
      return Promise.resolve({ error: opcoes.erroNaEscrita ?? null })
    }
    q["delete"] = () => q
    // biome-ignore lint/suspicious/noThenProperty: reproduz o builder aguardável do PostgREST
    Object.defineProperty(q, "then", {
      value: (resolve: (valor: unknown) => unknown) =>
        Promise.resolve(
          resolve(
            opcoes.erroNaLeitura === undefined
              ? { data: [...estado.values()].map((linha) => ({ ...linha })), error: null }
              : { data: null, error: opcoes.erroNaLeitura },
          ),
        ),
    })
    return q
  })

  return { client: { from } as never, upserts, apagados, estado }
}

function autenticar(opcoes: Opcoes = {}) {
  const mock = cliente(opcoes)
  vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: PESSOA },
    cliente: mock.client,
    cabecalhos: {},
  } as never)
  return mock
}

function gravacao(corpo: unknown, opcoes: { cabecalho?: boolean; origem?: string } = {}) {
  const headers: Record<string, string> = { origin: opcoes.origem ?? ORIGEM }
  if (opcoes.cabecalho !== false) headers["x-bivaque-app"] = "bivaque-spa"
  headers["content-type"] = "application/json"
  return new NextRequest(URL_DA_ROTA, {
    method: "PUT",
    headers,
    body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
  })
}

function leitura() {
  return new NextRequest(URL_DA_ROTA, { method: "GET", headers: { origin: ORIGEM } })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("BIVAQUE_APP_ORIGINS", "")
  vi.mocked(resolverSessaoDaRequisicao).mockResolvedValue({
    estado: "recusada",
    sessao: { estado: "recusada", motivo: "sem-credencial" },
  } as never)
})

describe("GET /api/app/voce/afiliacao", () => {
  it("sem nada declarado devolve os dois campos vazios e as chaves desligadas", async () => {
    autenticar()
    const resposta = await GET(leitura())
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toEqual({
      afiliacao: { armedForce: null, om: null, armedForceVisible: false, omVisible: false },
    })
  })

  it("devolve o que a RLS de dono entregou, com o estado de visibilidade de cada campo", async () => {
    autenticar({
      linhas: [
        { field: "armed_force", value: "marinha", is_visible: true },
        { field: "om", value: "12º BIS", is_visible: false },
      ],
    })
    const resposta = await GET(leitura())
    const corpo = await resposta.json()
    expect(corpo).toEqual({
      afiliacao: {
        armedForce: "marinha",
        om: "12º BIS",
        armedForceVisible: true,
        omVisible: false,
      },
    })
    // A GET não expõe o nome interno da coluna, só o estado das chaves.
    expect(JSON.stringify(corpo)).not.toContain("is_visible")
  })

  it("linha fora dos dois campos aprovados é ignorada, nunca exibida", async () => {
    autenticar({ linhas: [{ field: "posto", value: "coronel", is_visible: true }] })
    expect(await (await GET(leitura())).json()).toEqual({
      afiliacao: { armedForce: null, om: null, armedForceVisible: false, omVisible: false },
    })
  })

  it("sem sessão responde 401", async () => {
    expect((await GET(leitura())).status).toBe(401)
  })

  it("falha de leitura é 503 sem eco", async () => {
    autenticar({ erroNaLeitura: { code: "XX000", message: "segredo do banco" } })
    const resposta = await GET(leitura())
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo do banco")
  })
})

describe("PUT /api/app/voce/afiliacao", () => {
  it("omissão da visibilidade grava is_visible false quando a linha ainda não existe", async () => {
    const mock = autenticar()
    const resposta = await PUT(gravacao({ armedForce: "exercito", om: "  1º BIS  " }))
    expect(resposta.status).toBe(200)
    expect(mock.upserts).toEqual([
      [
        {
          user_id: PESSOA,
          field: "armed_force",
          value: "exercito",
          is_visible: false,
          updated_at: expect.any(String),
        },
        {
          user_id: PESSOA,
          field: "om",
          value: "1º BIS",
          is_visible: false,
          updated_at: expect.any(String),
        },
      ],
    ])
    expect(mock.apagados).toEqual([])
    expect(await resposta.json()).toEqual({
      afiliacao: {
        armedForce: "exercito",
        om: "1º BIS",
        armedForceVisible: false,
        omVisible: false,
      },
    })
  })

  it("liga só a Força: a OM omitida fica desligada", async () => {
    const mock = autenticar()
    const resposta = await PUT(
      gravacao({ armedForce: "marinha", om: "CMA", armedForceVisible: true }),
    )
    expect(resposta.status).toBe(200)
    expect(mock.estado.get(`${PESSOA}:armed_force`)).toEqual({
      field: "armed_force",
      value: "marinha",
      is_visible: true,
    })
    expect(mock.estado.get(`${PESSOA}:om`)).toEqual({
      field: "om",
      value: "CMA",
      is_visible: false,
    })
    expect(await resposta.json()).toEqual({
      afiliacao: {
        armedForce: "marinha",
        om: "CMA",
        armedForceVisible: true,
        omVisible: false,
      },
    })
  })

  it("liga só a OM: a Força omitida fica desligada", async () => {
    const mock = autenticar()
    const resposta = await PUT(gravacao({ armedForce: "marinha", om: "CMA", omVisible: true }))
    expect(resposta.status).toBe(200)
    expect(mock.estado.get(`${PESSOA}:armed_force`)?.is_visible).toBe(false)
    expect(mock.estado.get(`${PESSOA}:om`)?.is_visible).toBe(true)
    expect(await resposta.json()).toEqual({
      afiliacao: {
        armedForce: "marinha",
        om: "CMA",
        armedForceVisible: false,
        omVisible: true,
      },
    })
  })

  it("liga as duas chaves e devolve as duas ligadas", async () => {
    const mock = autenticar()
    const resposta = await PUT(
      gravacao({
        armedForce: "aeronautica",
        om: "1º COMAR",
        armedForceVisible: true,
        omVisible: true,
      }),
    )
    expect(resposta.status).toBe(200)
    expect(mock.estado.get(`${PESSOA}:armed_force`)?.is_visible).toBe(true)
    expect(mock.estado.get(`${PESSOA}:om`)?.is_visible).toBe(true)
    expect(await resposta.json()).toEqual({
      afiliacao: {
        armedForce: "aeronautica",
        om: "1º COMAR",
        armedForceVisible: true,
        omVisible: true,
      },
    })
  })

  it("omitir a visibilidade numa linha já ligada preserva o estado atual", async () => {
    const mock = autenticar({
      linhas: [
        { field: "armed_force", value: "exercito", is_visible: true },
        { field: "om", value: "CMA", is_visible: false },
      ],
    })
    const resposta = await PUT(gravacao({ armedForce: "marinha" }))
    expect(resposta.status).toBe(200)
    expect(mock.upserts).toEqual([
      [
        {
          user_id: PESSOA,
          field: "armed_force",
          value: "marinha",
          is_visible: true,
          updated_at: expect.any(String),
        },
      ],
    ])
    expect(await resposta.json()).toEqual({
      afiliacao: {
        armedForce: "marinha",
        om: "CMA",
        armedForceVisible: true,
        omVisible: false,
      },
    })
  })

  it("visibilidade sem valor em linha existente liga e desliga sem redigitar o valor", async () => {
    const mock = autenticar({
      linhas: [{ field: "om", value: "1º BIS", is_visible: false }],
    })
    const liga = await PUT(gravacao({ omVisible: true }))
    expect(liga.status).toBe(200)
    expect(mock.estado.get(`${PESSOA}:om`)).toEqual({
      field: "om",
      value: "1º BIS",
      is_visible: true,
    })
    expect(await liga.json()).toEqual({
      afiliacao: { armedForce: null, om: "1º BIS", armedForceVisible: false, omVisible: true },
    })

    const desliga = await PUT(gravacao({ omVisible: false }))
    expect(desliga.status).toBe(200)
    expect(mock.estado.get(`${PESSOA}:om`)?.is_visible).toBe(false)
    expect(await desliga.json()).toEqual({
      afiliacao: { armedForce: null, om: "1º BIS", armedForceVisible: false, omVisible: false },
    })
  })

  it.each([
    ["Força", { armedForceVisible: true }, "Informe a Força Armada antes de exibi-la."],
    ["OM", { omVisible: true }, "Informe a unidade antes de exibi-la."],
  ])("ligar %s sem linha existente é 400 e não grava nada", async (_, corpo, mensagem) => {
    const mock = autenticar()
    const resposta = await PUT(gravacao(corpo))
    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toMatchObject({ erro: "dados-invalidos", mensagem })
    expect(mock.upserts).toEqual([])
    expect(mock.apagados).toEqual([])
  })

  it.each([
    ["is_visible no corpo", { armedForce: "marinha", is_visible: true }],
    ["visibilidade com outro nome", { om: "1º BIS", visivel: true }],
    ["chave em camel errado", { om: "1º BIS", omVisivel: true }],
    ["visibilidade string", { armedForce: "marinha", armedForceVisible: "true" }],
    ["visibilidade nula", { om: "1º BIS", omVisible: null }],
    ["visibilidade número", { om: "1º BIS", omVisible: 1 }],
  ])("corpo com %s é 400 e não grava nada", async (_, corpo) => {
    const mock = autenticar()
    expect((await PUT(gravacao(corpo))).status).toBe(400)
    expect(mock.upserts).toEqual([])
    expect(mock.apagados).toEqual([])
  })

  it("campo vazio apaga a linha: é o remover que existe (D3)", async () => {
    const mock = autenticar({
      linhas: [
        { field: "armed_force", value: "marinha", is_visible: true },
        { field: "om", value: "CMA", is_visible: true },
      ],
    })
    const resposta = await PUT(gravacao({ om: null }))
    expect(resposta.status).toBe(200)
    expect(mock.upserts).toEqual([])
    expect(mock.apagados).toEqual([{ campos: ["om"], user_id: PESSOA }])
    expect(await resposta.json()).toEqual({
      afiliacao: {
        armedForce: "marinha",
        om: null,
        armedForceVisible: true,
        omVisible: false,
      },
    })
  })

  it("limpar o campo apaga a linha mesmo com visibilidade true no mesmo corpo", async () => {
    const mock = autenticar({ linhas: [{ field: "om", value: "CMA", is_visible: true }] })
    const resposta = await PUT(gravacao({ om: "", omVisible: true }))
    expect(resposta.status).toBe(200)
    expect(mock.upserts).toEqual([])
    expect(mock.apagados).toEqual([{ campos: ["om"], user_id: PESSOA }])
    expect(await resposta.json()).toEqual({
      afiliacao: { armedForce: null, om: null, armedForceVisible: false, omVisible: false },
    })
  })

  it("limpar os dois campos apaga as duas linhas", async () => {
    const mock = autenticar()
    await PUT(gravacao({ armedForce: null, om: "" }))
    expect(mock.upserts).toEqual([])
    expect(mock.apagados).toEqual([{ campos: ["armed_force", "om"], user_id: PESSOA }])
  })

  it.each([
    ["força fora do enum", { armedForce: "fuzileiros" }],
    ["OM com CPF", { om: "52998224725" }],
    ["OM acima do teto", { om: "x".repeat(81) }],
  ])("%s é 400 e não grava nada", async (_, corpo) => {
    const mock = autenticar()
    const resposta = await PUT(gravacao(corpo))
    expect(resposta.status).toBe(400)
    expect((await resposta.json()).erro).toBe("dados-invalidos")
    expect(mock.upserts).toEqual([])
    expect(mock.apagados).toEqual([])
  })

  it.each([{}, "[]", { armedForce: 3 }, { om: 12 }])("corpo inválido %s é 400", async (corpo) => {
    autenticar()
    expect((await PUT(gravacao(corpo))).status).toBe(400)
  })

  it("sem sessão responde 401", async () => {
    expect((await PUT(gravacao({ om: "1º BIS" }))).status).toBe(401)
  })

  it("sem o cabeçalho do app e com origem fora da lista responde 403", async () => {
    const mock = autenticar()
    expect((await PUT(gravacao({ om: "1º BIS" }, { cabecalho: false }))).status).toBe(403)
    expect((await PUT(gravacao({ om: "1º BIS" }, { origem: "https://fora.example" }))).status).toBe(
      403,
    )
    expect(mock.upserts).toEqual([])
  })

  it("falha de leitura antes de gravar vira 503 sem eco e sem escrita", async () => {
    const mock = autenticar({ erroNaLeitura: { code: "XX000", message: "segredo do banco" } })
    const resposta = await PUT(gravacao({ om: "1º BIS" }))
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo do banco")
    expect(mock.upserts).toEqual([])
    expect(mock.apagados).toEqual([])
  })

  it("falha desconhecida do banco vira 503 sem eco", async () => {
    autenticar({ erroNaEscrita: { code: "XX000", message: "segredo do banco" } })
    const resposta = await PUT(gravacao({ om: "1º BIS" }))
    expect(resposta.status).toBe(503)
    expect(await resposta.text()).not.toContain("segredo do banco")
  })

  it("check do banco (23514) vira 400 com frase segura", async () => {
    autenticar({ erroNaEscrita: { code: "23514", message: "violates check constraint" } })
    const resposta = await PUT(gravacao({ om: "1º BIS" }))
    expect(resposta.status).toBe(400)
    expect(await resposta.text()).not.toContain("constraint")
  })
})

describe("OPTIONS /api/app/voce/afiliacao", () => {
  it("responde o preflight da origem do app", () => {
    expect(
      OPTIONS(new NextRequest(URL_DA_ROTA, { method: "OPTIONS", headers: { origin: ORIGEM } }))
        .status,
    ).toBe(204)
  })

  it("origem fora da lista não ganha preflight", () => {
    expect(
      OPTIONS(
        new NextRequest(URL_DA_ROTA, {
          method: "OPTIONS",
          headers: { origin: "https://fora.example" },
        }),
      ).status,
    ).toBe(403)
  })
})
