import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  decidirIndicacao,
  indicarProfissional,
  lerIndicacaoDoLink,
  lerMinhasIndicacoes,
  pedirParaAssumirOuRemover,
  retirarIndicacao,
  retirarMinhaFicha,
} from "@/lib/dados/indicacoes"
import { buscarNegocio, lerNegocios } from "@/lib/dados/negocios"
import {
  errosDaIndicacao,
  mensagemDaIndicacao,
  mensagemDoLink,
  telefoneParaTela,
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
  it("a prévia é GET e traz nome, área, cidade e o telefone MASCARADO, nada mais", async () => {
    const chamada = responder({
      indicacao: {
        nome: "Ju",
        categoria: "reparos",
        categoriaNome: "Reparos",
        cidade: "Manaus",
        telefoneMascarado: "(92) 9****-0001",
        telefone: "+5592955550001",
      },
    })
    const previa = await lerIndicacaoDoLink(TOKEN)
    expect(previa).toEqual({
      nome: "Ju",
      categoria: "reparos",
      categoriaNome: "Reparos",
      cidade: "Manaus",
      telefoneMascarado: "(92) 9****-0001",
    })
    expect(JSON.stringify(previa)).not.toContain("5555")
    expect(chamada.mock.calls[0]?.[1].method ?? "GET").toBe("GET")
  })

  it("aceitar manda a decisão e o telefone confirmado; recusar não manda telefone", async () => {
    const chamada = responder({ decisao: "aceita" })
    expect(await decidirIndicacao(TOKEN, "aceitar", "(92) 95555-0001")).toBe("aceita")
    expect(chamada.mock.calls[0]?.[1].method).toBe("POST")
    expect(JSON.parse(String(chamada.mock.calls[0]?.[1].body))).toEqual({
      decisao: "aceitar",
      telefone: "(92) 95555-0001",
    })
    const recusa = responder({ decisao: "recusada" })
    expect(await decidirIndicacao(TOKEN, "recusar", "92955550001")).toBe("recusada")
    expect(JSON.parse(String(recusa.mock.calls[0]?.[1].body))).toEqual({ decisao: "recusar" })
    responder({ decisao: "talvez" })
    await expect(decidirIndicacao(TOKEN, "aceitar", "92955550001")).rejects.toBeInstanceOf(
      FalhaDaApi,
    )
  })

  it("aceitar sem sessão é 401 tipado (a tela leva a pessoa a entrar)", async () => {
    responder({ autenticado: false, motivo: "sem-credencial" }, 401)
    await expect(decidirIndicacao(TOKEN, "aceitar", "92955550001")).rejects.toMatchObject({
      status: 401,
      codigo: "sem-sessao",
    })
  })

  it("link inexistente ou vencido é 404 uniforme", async () => {
    responder({ erro: "indicacao-nao-encontrada" }, 404)
    await expect(lerIndicacaoDoLink(TOKEN)).rejects.toMatchObject({ status: 404 })
  })
})

describe("retirar minha ficha", () => {
  it("POST sem corpo e confirmação do id; 404 igual para quem não aceitou", async () => {
    const chamada = responder({ retirada: "n9" })
    await retirarMinhaFicha("n9")
    expect(chamada.mock.calls[0]?.[0]).toBe("/api/app/negocios/n9/retirar")
    expect(chamada.mock.calls[0]?.[1].method).toBe("POST")
    responder({ retirada: "outra" })
    await expect(retirarMinhaFicha("n9")).rejects.toBeInstanceOf(FalhaDaApi)
    responder({ erro: "negocio-nao-encontrado" }, 404)
    await expect(retirarMinhaFicha("n9")).rejects.toMatchObject({ status: 404 })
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
      proximoIndicado: "n2",
      categorias: [],
      cidade: "Manaus",
      proximo: null,
    })
    const lida = await lerNegocios({})
    expect(lida.indicados).toHaveLength(1)
    expect(lida.proximoIndicado).toBe("n2")
    responder({ negocios: [], categorias: [], cidade: "Manaus", proximo: null })
    const sem = await lerNegocios({})
    expect(sem.indicados).toEqual([])
    expect(sem.proximoIndicado).toBeNull()
  })

  it("a página seguinte das indicadas manda o cursor próprio", async () => {
    const chamada = responder({
      negocios: [],
      indicados: [],
      proximoIndicado: null,
      categorias: [],
      cidade: "Manaus",
      proximo: null,
    })
    await lerNegocios({ categoria: "pets", indicadosDepois: "n2" })
    expect(chamada.mock.calls[0]?.[0]).toBe("/api/app/negocios?categoria=pets&indicadosDepois=n2")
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
      negocio: {
        ...base,
        indicado: true,
        telefone: "+5592999990000",
        minha: true,
        podePedir: false,
      },
    })
    const indicada = await buscarNegocio("n2")
    expect(indicada.indicado).toBe(true)
    expect(indicada.telefone).toBe("+5592999990000")
    expect(indicada.minha).toBe(true)
    responder({ negocio: { ...base, indicado: false, telefone: null, podePedir: true } })
    const comum = await buscarNegocio("n2")
    expect(comum.telefone).toBeNull()
    expect(comum.minha).toBe(false)
  })
})

describe("formulário de indicação", () => {
  it("mostra o telefone como a pessoa lê e deixa de lado o que não é brasileiro", () => {
    expect(telefoneParaTela("+5592955550001")).toBe("(92) 95555-0001")
    expect(telefoneParaTela("+559232341234")).toBe("(92) 3234-1234")
    expect(telefoneParaTela("+14155552671")).toBe("+14155552671")
  })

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
