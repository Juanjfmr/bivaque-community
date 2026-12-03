import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  decidirIndicacao,
  indicarProfissional,
  lerIndicacaoDoLink,
  lerMinhasIndicacoes,
  pedirParaAssumirOuRemover,
  retirarIndicacao,
} from "@/lib/dados/indicacoes"
import { buscarNegocio, lerNegocios } from "@/lib/dados/negocios"
import {
  errosDaIndicacao,
  mensagemDaIndicacao,
  mensagemDoLink,
  telefoneValido,
} from "@/src/negocios/formularioDeIndicacao"

// V1-004 — a porta de dados da indicação com consentimento. O parser é estrito, a prévia do
// link só lê e o telefone de uma indicação pendente não existe em nenhuma resposta para o app.

function responder(corpo: unknown, status = 200) {
  const fetch = vi.fn(
    async (_caminho: string, _init: RequestInit) => new Response(JSON.stringify(corpo), { status }),
  )
  vi.stubGlobal("fetch", fetch)
  return fetch
}
afterEach(() => vi.unstubAllGlobals())

const TOKEN = "ab".repeat(32)

describe("indicações do próprio membro", () => {
  it("lê só pendentes (id e área) e as categorias", async () => {
    responder({
      pendentes: [{ id: "i1", categoria: "reparos", categoriaNome: "Reparos" }],
      categorias: [{ id: "reparos", nome: "Reparos" }],
    })
    const lido = await lerMinhasIndicacoes()
    expect(lido.pendentes).toEqual([{ id: "i1", categoria: "reparos", categoriaNome: "Reparos" }])
    expect(Object.keys(lido.pendentes[0] ?? {}).sort()).toEqual([
      "categoria",
      "categoriaNome",
      "id",
    ])
  })

  it("falha alto quando o contrato quebra", async () => {
    responder({ pendentes: "nada", categorias: [] })
    await expect(lerMinhasIndicacoes()).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("cria pelo POST e só aceita link da entrada do app", async () => {
    const chamada = responder(
      { indicacao: { id: "i1", caminho: `/app/entrar?indicacao=${TOKEN}` } },
      201,
    )
    const criada = await indicarProfissional({
      nome: "Ju",
      telefone: "92999990000",
      categoria: "reparos",
    })
    expect(criada.caminho).toBe(`/app/entrar?indicacao=${TOKEN}`)
    expect(chamada.mock.calls[0]?.[1].method).toBe("POST")
    responder({ indicacao: { id: "i1", caminho: "https://outro.example/x" } }, 201)
    await expect(
      indicarProfissional({ nome: "Ju", telefone: "92999990000", categoria: "reparos" }),
    ).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("retira pelo DELETE e exige a confirmação do id", async () => {
    const chamada = responder({ retirada: "i1" })
    await retirarIndicacao("i1")
    expect(chamada.mock.calls[0]?.[1].method).toBe("DELETE")
    responder({ retirada: "outro" })
    await expect(retirarIndicacao("i1")).rejects.toBeInstanceOf(FalhaDaApi)
  })
})

describe("link do profissional", () => {
  it("a prévia é GET e traz só nome, área e cidade", async () => {
    const chamada = responder({
      indicacao: { nome: "Ju", categoria: "reparos", categoriaNome: "Reparos", cidade: "Manaus" },
    })
    const previa = await lerIndicacaoDoLink(TOKEN)
    expect(previa).toEqual({
      nome: "Ju",
      categoria: "reparos",
      categoriaNome: "Reparos",
      cidade: "Manaus",
    })
    expect(chamada.mock.calls[0]?.[1].method ?? "GET").toBe("GET")
  })

  it("só o POST decide, com a decisão no corpo", async () => {
    const chamada = responder({ decisao: "aceita" })
    expect(await decidirIndicacao(TOKEN, "aceitar")).toBe("aceita")
    expect(chamada.mock.calls[0]?.[1].method).toBe("POST")
    expect(JSON.parse(String(chamada.mock.calls[0]?.[1].body))).toEqual({ decisao: "aceitar" })
    responder({ decisao: "recusada" })
    expect(await decidirIndicacao(TOKEN, "recusar")).toBe("recusada")
    responder({ decisao: "talvez" })
    await expect(decidirIndicacao(TOKEN, "aceitar")).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("link inexistente ou vencido é 404 uniforme", async () => {
    responder({ erro: "indicacao-nao-encontrada" }, 404)
    await expect(lerIndicacaoDoLink(TOKEN)).rejects.toMatchObject({ status: 404 })
  })
})

describe("assumir ou remover", () => {
  it("omite contato e mensagem vazios e exige o recebido", async () => {
    const chamada = responder({ recebido: true }, 202)
    await pedirParaAssumirOuRemover("n1", { tipo: "assumir", contato: " ", mensagem: "" })
    expect(JSON.parse(String(chamada.mock.calls[0]?.[1].body))).toEqual({ tipo: "assumir" })
    responder({}, 202)
    await expect(
      pedirParaAssumirOuRemover("n1", { tipo: "remover", contato: "", mensagem: "" }),
    ).rejects.toBeInstanceOf(FalhaDaApi)
  })
})

describe("fichas indicadas na lista e na ficha", () => {
  const resumo = {
    id: "n2",
    nome: "Ju",
    categoria: "reparos",
    categoriaNome: "Reparos",
    descricao: null,
  }
  it("lê indicados separados dos negócios, e ausente vira vazio", async () => {
    responder({
      negocios: [],
      indicados: [resumo],
      categorias: [],
      cidade: "Manaus",
      proximo: null,
    })
    expect((await lerNegocios({})).indicados).toHaveLength(1)
    responder({ negocios: [], categorias: [], cidade: "Manaus", proximo: null })
    expect((await lerNegocios({})).indicados).toEqual([])
  })

  it("a ficha indicada traz o telefone; a comum, não", async () => {
    const base = {
      ...resumo,
      descricao: null,
      cidade: "Manaus",
      foto: null,
      fotoDescricao: null,
      servicos: [],
      horario: null,
      bairros: [],
    }
    responder({
      negocio: { ...base, indicado: true, telefone: "+5592999990000", podePedir: false },
    })
    const indicada = await buscarNegocio("n2")
    expect(indicada.indicado).toBe(true)
    expect(indicada.telefone).toBe("+5592999990000")
    responder({ negocio: { ...base, indicado: false, telefone: null, podePedir: true } })
    expect((await buscarNegocio("n2")).telefone).toBeNull()
  })
})

describe("formulário de indicação", () => {
  it("valida nome, telefone e área campo a campo", () => {
    expect(errosDaIndicacao("J", "123", "")).toEqual({
      nome: expect.any(String),
      telefone: expect.any(String),
      categoria: expect.any(String),
    })
    expect(errosDaIndicacao("Ju", "(92) 99999-0000", "reparos")).toEqual({})
    expect(telefoneValido("+55 92 99999-0000")).toBe(true)
    expect(telefoneValido("abc")).toBe(false)
  })

  it("nunca mostra o texto cru do servidor quando ele está indisponível", () => {
    const indisponivel = new FalhaDaApi("indisponivel", 503, null, "pg: erro interno")
    expect(mensagemDaIndicacao(indisponivel)).not.toContain("pg:")
    expect(mensagemDoLink(indisponivel)).toContain("Tente de novo")
  })
})
