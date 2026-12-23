import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("web/lib/app-api/sessao-do-next", () => ({ resolverSessaoDaRequisicao: vi.fn() }))

import { PATCH as gravar, GET as ler } from "web/app/api/app/mudanca/route"
import { resolverSessaoDaRequisicao } from "web/lib/app-api/sessao-do-next"

const resolver = vi.mocked(resolverSessaoDaRequisicao)

const USER = "20000000-0000-4000-8000-000000000001"
const BASE = "http://localhost:3000/api/app/mudanca"
const headers = { origin: "http://localhost:3000", "x-bivaque-app": "bivaque-spa" }

type Resultado = { data: unknown; error: { message: string; code?: string } | null }
type Operacao = {
  tipo: "select" | "rpc"
  tabela?: string
  colunas?: string
  iguais: readonly [string, string][]
  funcao?: string
  args?: unknown
}

function mockClient(opcoes: { plano?: Resultado; chegada?: Resultado; rpc?: Resultado } = {}) {
  const registro: Operacao[] = []
  const vazio: Resultado = { data: null, error: null }

  function consulta(tabela: string) {
    const operacao: Operacao = { tipo: "select", tabela, iguais: [] }
    const alvo = {
      select: (colunas?: string) => {
        operacao.colunas = colunas
        return alvo
      },
      eq: (coluna: string, valor: string) => {
        operacao.iguais.push([coluna, valor])
        return alvo
      },
      maybeSingle: () => {
        registro.push({ ...operacao, iguais: [...operacao.iguais] })
        const resultado =
          tabela === "moving_plans" ? (opcoes.plano ?? vazio) : (opcoes.chegada ?? vazio)
        return Promise.resolve(resultado)
      },
    }
    return alvo
  }

  const from = vi.fn((tabela: string) => consulta(tabela))
  const rpc = vi.fn((funcao: string, args: unknown) => {
    registro.push({ tipo: "rpc", iguais: [], funcao, args })
    return Promise.resolve(opcoes.rpc ?? { data: null, error: null })
  })
  return { client: { from, rpc } as never, registro }
}

function authenticate(client: unknown) {
  resolver.mockResolvedValue({
    estado: "autenticada",
    via: "cookie",
    usuario: { id: USER, email: "pessoa@example.invalid", appMetadata: {} },
    cliente: client,
    cabecalhos: {},
  } as never)
}

function semSessao() {
  resolver.mockResolvedValue({
    estado: "recusada",
    sessao: { estado: "recusada", motivo: "sem-credencial" },
  } as never)
}

function requisicao(
  metodo: "GET" | "PATCH",
  corpo?: unknown,
  cabecalhos: Record<string, string> = headers,
) {
  return new NextRequest(BASE, {
    method: metodo,
    headers:
      corpo === undefined ? cabecalhos : { ...cabecalhos, "content-type": "application/json" },
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
  })
}

async function json(resposta: Response) {
  return resposta.json() as Promise<Record<string, unknown>>
}

function mesAtual(deslocamento: number): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date())
  const ano = Number(partes.find((parte) => parte.type === "year")?.value)
  const mes = Number(partes.find((parte) => parte.type === "month")?.value)
  const total = ano * 12 + (mes - 1) + deslocamento
  return `${String((total % 12) + 1).padStart(2, "0")}/${Math.floor(total / 12)}`
}

function diaDoMes(deslocamento: number): string {
  const [mm, aaaa] = mesAtual(deslocamento).split("/")
  return `${aaaa}-${mm}-15`
}

describe("GET /api/app/mudanca", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    semSessao()
  })

  it("sem sessão responde 401 e não consulta o banco", async () => {
    const mock = mockClient()
    const resposta = await ler(requisicao("GET"))
    expect(resposta.status).toBe(401)
    expect(mock.registro).toEqual([])
  })

  it("devolve o plano gravado da sessão", async () => {
    const mock = mockClient({
      plano: {
        data: { month: "03/2027", done: ["g1a"], dismissed: ["g1b"] },
        error: null,
      },
    })
    authenticate(mock.client)
    const resposta = await ler(requisicao("GET"))
    expect(resposta.status).toBe(200)
    expect(await json(resposta)).toEqual({
      mes: "03/2027",
      feitos: ["g1a"],
      dispensados: ["g1b"],
    })
    expect(mock.registro[0]).toMatchObject({
      tipo: "select",
      tabela: "moving_plans",
      iguais: [["profile_id", USER]],
    })
    // Ler nunca grava nem chama RPC.
    expect(mock.registro.some((operacao) => operacao.tipo === "rpc")).toBe(false)
  })

  it("sem plano gravado, o mês vem da chegada declarada (só mês e ano)", async () => {
    const mock = mockClient({
      plano: { data: null, error: null },
      chegada: { data: { arrival_date: diaDoMes(1) }, error: null },
    })
    authenticate(mock.client)
    const resposta = await ler(requisicao("GET"))
    expect(resposta.status).toBe(200)
    expect(await json(resposta)).toEqual({ mes: mesAtual(1), feitos: [], dispensados: [] })
    expect(mock.registro.map((operacao) => operacao.tabela)).toEqual([
      "moving_plans",
      "member_entry_moments",
    ])
  })

  it("plano gravado com mês nulo não volta a inventar o mês da chegada", async () => {
    const mock = mockClient({
      plano: { data: { month: null, done: [], dismissed: [] }, error: null },
      chegada: { data: { arrival_date: "2027-02-15" }, error: null },
    })
    authenticate(mock.client)
    expect(await json(await ler(requisicao("GET")))).toEqual({
      mes: null,
      feitos: [],
      dispensados: [],
    })
  })

  it("mês herdado da chegada fora da janela aceita vira null na leitura", async () => {
    for (const arrival_date of ["2000-05-10", "2099-12-01"]) {
      const mock = mockClient({
        plano: { data: null, error: null },
        chegada: { data: { arrival_date }, error: null },
      })
      authenticate(mock.client)
      const resposta = await ler(requisicao("GET"))
      expect(resposta.status, arrival_date).toBe(200)
      expect(await json(resposta), arrival_date).toEqual({
        mes: null,
        feitos: [],
        dispensados: [],
      })
    }
  })

  it("falha de leitura vira 503 sem eco do banco", async () => {
    const mock = mockClient({
      plano: { data: null, error: { message: "segredo do banco" } },
    })
    authenticate(mock.client)
    const resposta = await ler(requisicao("GET"))
    expect(resposta.status).toBe(503)
    const corpo = await json(resposta)
    expect(corpo).toEqual({ erro: "leitura-indisponivel" })
    expect(JSON.stringify(corpo)).not.toContain("segredo")
  })
})

describe("PATCH /api/app/mudanca", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    semSessao()
  })

  it("PATCH /api/app/mudanca recusa ausência de sessão e origem fora da lista", async () => {
    const mock = mockClient()
    expect((await gravar(requisicao("PATCH", { passo: "g1a", estado: "feito" }))).status).toBe(401)

    authenticate(mock.client)
    const deFora = await gravar(
      requisicao(
        "PATCH",
        { passo: "g1a", estado: "feito" },
        { origin: "https://exemplo.invalid", "x-bivaque-app": "bivaque-spa" },
      ),
    )
    expect(deFora.status).toBe(403)
    expect(await json(deFora)).toEqual({ erro: "origem-recusada" })
    const semCabecalho = await gravar(
      requisicao("PATCH", { passo: "g1a", estado: "feito" }, { origin: "http://localhost:3000" }),
    )
    expect(semCabecalho.status).toBe(403)
    expect(await json(semCabecalho)).toEqual({ erro: "cabecalho-ausente" })
    expect(mock.registro).toEqual([])
  })

  it("corpo estrito: campo sobrando, passo torto, estado desconhecido ou os dois juntos são 400", async () => {
    const mock = mockClient()
    authenticate(mock.client)
    for (const corpo of [
      { passo: "g1a", estado: "feito", mes: "03/2027" },
      { passo: "G1A", estado: "feito" },
      { passo: "g1a", estado: "pronto" },
      { passo: "g1a", estado: "feito", extra: true },
      { mes: "13/2027" },
      { mes: "03/2027", extra: 1 },
      {},
    ]) {
      const resposta = await gravar(requisicao("PATCH", corpo))
      expect(resposta.status, JSON.stringify(corpo)).toBe(400)
      expect(await json(resposta), JSON.stringify(corpo)).toEqual({ erro: "dados-invalidos" })
    }
    expect(mock.registro).toEqual([])
  })

  it("passo grava pela função atômica e devolve o estado relido", async () => {
    const mock = mockClient({
      rpc: { data: null, error: null },
      plano: { data: { month: "03/2027", done: ["g1a"], dismissed: [] }, error: null },
    })
    authenticate(mock.client)
    const resposta = await gravar(requisicao("PATCH", { passo: "g1a", estado: "feito" }))
    expect(resposta.status).toBe(200)
    expect(await json(resposta)).toEqual({ mes: "03/2027", feitos: ["g1a"], dispensados: [] })
    expect(mock.registro[0]).toMatchObject({
      tipo: "rpc",
      funcao: "moving_plan_set_step",
      args: { p_step: "g1a", p_state: "feito" },
    })
  })

  it("mês aceita null e a janela de 1 ano atrás a 2 anos à frente", async () => {
    const mock = mockClient({
      rpc: { data: null, error: null },
      plano: { data: null, error: null },
    })
    authenticate(mock.client)

    const ok = await gravar(requisicao("PATCH", { mes: mesAtual(-12) }))
    expect(ok.status).toBe(200)
    const okMax = await gravar(requisicao("PATCH", { mes: mesAtual(24) }))
    expect(okMax.status).toBe(200)
    const limpar = await gravar(requisicao("PATCH", { mes: null }))
    expect(limpar.status).toBe(200)

    const foraAtras = await gravar(requisicao("PATCH", { mes: mesAtual(-13) }))
    expect(foraAtras.status).toBe(400)
    const foraFrente = await gravar(requisicao("PATCH", { mes: mesAtual(25) }))
    expect(foraFrente.status).toBe(400)
    const chamadas = mock.registro.filter((operacao) => operacao.tipo === "rpc")
    expect(chamadas.map((operacao) => operacao.args)).toEqual([
      { p_month: mesAtual(-12) },
      { p_month: mesAtual(24) },
      { p_month: null },
    ])
  })

  it("erros do banco viram 400, 429, 403 e 503 sem eco", async () => {
    const casos: readonly [string, number, string][] = [
      ["22023", 400, "dados-invalidos"],
      ["54000", 429, "limite"],
      ["42501", 403, "conta-vetada"],
      ["XX000", 503, "escrita-indisponivel"],
    ]
    for (const [code, status, erro] of casos) {
      const mock = mockClient({ rpc: { data: null, error: { message: "segredo", code } } })
      authenticate(mock.client)
      const resposta = await gravar(requisicao("PATCH", { passo: "g1a", estado: "feito" }))
      expect(resposta.status, code).toBe(status)
      const corpo = await json(resposta)
      expect(corpo["erro"], code).toBe(erro)
      expect(JSON.stringify(corpo)).not.toContain("segredo")
    }
  })

  it("falha de leitura depois de gravar vira 503 sem eco", async () => {
    const mock = mockClient({
      rpc: { data: null, error: null },
      plano: { data: null, error: { message: "segredo" } },
    })
    authenticate(mock.client)
    const resposta = await gravar(requisicao("PATCH", { passo: "g1a", estado: "feito" }))
    expect(resposta.status).toBe(503)
    expect(await json(resposta)).toEqual({ erro: "escrita-indisponivel" })
  })
})
