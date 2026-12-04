import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  apagarNota,
  buscarNegocio,
  lerMinhaFicha,
  lerNotas,
  mudarPrecoDoServico,
  publicarNota,
  publicarServico,
  salvarDetalhes,
} from "@/lib/dados/negocios"
import {
  bairrosDoTexto,
  centavosDoTexto,
  dataDaNota,
  mensagemDaNota,
  precoEmReais,
  precoParaCampo,
  validarDetalhes,
  validarNota,
  validarPreco,
} from "@/src/negocios/formulario"

// V1-003 — a ficha rica pela porta do app: horário, bairros, preço em centavos e as notas
// datadas da vizinhança. O parser é estrito: contrato quebrado falha alto.

function responder(corpo: unknown, status = 200) {
  const fetch = vi.fn(
    async (_caminho: string, _init: RequestInit) => new Response(JSON.stringify(corpo), { status }),
  )
  vi.stubGlobal("fetch", fetch)
  return fetch
}
afterEach(() => vi.unstubAllGlobals())

const negocio = {
  id: "n1",
  nome: "Marmitas da Ju",
  categoria: "alimentacao",
  categoriaNome: "Alimentação",
  descricao: null,
  cidade: "Manaus",
  podePedir: true,
  salvo: false,
  reivindicado: true,
  indicacoes: 0,
  instagram: null,
  linkExterno: null,
  telefone: null,
  telefoneSecundario: null,
  foto: null,
  fotoDescricao: null,
  servicos: [
    { id: "s1", titulo: "Marmita", descricao: null, precoCentavos: 2590 },
    { id: "s2", titulo: "Doce", descricao: null, precoCentavos: null },
  ],
  horario: "Seg a sex, 8h às 18h",
  bairros: ["Centro", "Flores"],
}

describe("ficha pública rica", () => {
  it("lê horário, bairros e preço em centavos (nulo é sob consulta, não zero)", async () => {
    responder({ negocio })
    const lido = await buscarNegocio("n1")
    expect(lido.horario).toBe("Seg a sex, 8h às 18h")
    expect(lido.bairros).toEqual(["Centro", "Flores"])
    expect(lido.servicos.map((item) => item.precoCentavos)).toEqual([2590, null])
  })

  it.each([
    ["sem horario", { horario: undefined }],
    ["sem bairros", { bairros: undefined }],
    ["bairro vazio", { bairros: ["Centro", " "] }],
    ["bairro não texto", { bairros: [3] }],
    [
      "preço fracionado",
      { servicos: [{ id: "s", titulo: "x", descricao: null, precoCentavos: 10.5 }] },
    ],
    [
      "preço negativo",
      { servicos: [{ id: "s", titulo: "x", descricao: null, precoCentavos: -1 }] },
    ],
    ["preço texto", { servicos: [{ id: "s", titulo: "x", descricao: null, precoCentavos: "9" }] }],
    ["serviço sem preço", { servicos: [{ id: "s", titulo: "x", descricao: null }] }],
  ])("contrato quebrado falha alto: %s", async (_nome, mudanca) => {
    responder({ negocio: { ...negocio, ...mudanca } })
    await expect(buscarNegocio("n1")).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("Meu negócio lê os mesmos campos", async () => {
    responder({
      negocio: { ...negocio, fotos: [] },
      categorias: [],
      tipoDaConta: "membro",
    })
    const lida = await lerMinhaFicha()
    expect(lida.ficha?.horario).toBe("Seg a sex, 8h às 18h")
    expect(lida.ficha?.bairros).toEqual(["Centro", "Flores"])
    expect(lida.ficha?.servicos[0]?.precoCentavos).toBe(2590)
  })
})

describe("gravação do dono", () => {
  it("horário e bairros vão por PATCH e o que volta é o que o banco guardou", async () => {
    const fetch = responder({ detalhes: { horario: "Seg a sex", bairros: ["Centro"] } })
    await expect(
      salvarDetalhes({ horario: "  Seg a sex  ", bairros: ["Centro"] }),
    ).resolves.toEqual({
      horario: "Seg a sex",
      bairros: ["Centro"],
    })
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/app/negocio/detalhes")
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({
      method: "PATCH",
      body: '{"horario":"Seg a sex","bairros":["Centro"]}',
    })
  })

  it("horário em branco vai como nulo", async () => {
    const fetch = responder({ detalhes: { horario: null, bairros: [] } })
    await salvarDetalhes({ horario: "   ", bairros: [] })
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({ body: '{"horario":null,"bairros":[]}' })
  })

  it("falha do servidor sobe como falha, não como sucesso", async () => {
    responder({ erro: "escrita-indisponivel" }, 503)
    await expect(salvarDetalhes({ horario: "x", bairros: [] })).rejects.toMatchObject({
      codigo: "indisponivel",
    })
  })

  it("publica o item com preço e muda ou tira o preço depois", async () => {
    const fetch = responder({ servicos: negocio.servicos }, 201)
    await publicarServico({ titulo: "Marmita", descricao: "", precoCentavos: 2590 })
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      body: '{"titulo":"Marmita","descricao":"","precoCentavos":2590}',
    })
    await mudarPrecoDoServico("s1", null)
    expect(fetch.mock.calls[1]?.[0]).toBe("/api/app/negocio/catalogo/s1")
    expect(fetch.mock.calls[1]?.[1]).toMatchObject({
      method: "PATCH",
      body: '{"precoCentavos":null}',
    })
  })
})

describe("notas da vizinhança", () => {
  const nota = {
    id: "a1",
    texto: "Entrega rápida.",
    criadaEm: "2026-11-30T12:00:00Z",
    minha: false,
  }

  it("lê as notas e o cursor, sem autor no tipo", async () => {
    const fetch = responder({ notas: [nota], proximo: "2026-11-29T12:00:00Z" })
    const lida = await lerNotas("n1", { depois: "2026-11-30T12:00:00Z" })
    expect(fetch.mock.calls[0]?.[0]).toBe(
      "/api/app/negocios/n1/notas?depois=2026-11-30T12%3A00%3A00Z",
    )
    expect(lida.notas).toEqual([nota])
    expect(lida.proximo).toBe("2026-11-29T12:00:00Z")
    expect(Object.keys(lida.notas[0] ?? {}).sort()).toEqual(["criadaEm", "id", "minha", "texto"])
  })

  it("nota fora do contrato falha alto", async () => {
    responder({ notas: [{ id: "a1", texto: "x" }], proximo: null })
    await expect(lerNotas("n1")).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("falha de leitura sobe como falha, nunca como lista vazia", async () => {
    responder({ erro: "leitura-indisponivel" }, 503)
    await expect(lerNotas("n1")).rejects.toMatchObject({ codigo: "indisponivel" })
  })

  it("publica só o texto e apaga pelo id da nota", async () => {
    const fetch = responder({ nota: { ...nota, minha: true } }, 201)
    await expect(publicarNota("n1", "Entrega rápida.")).resolves.toMatchObject({ minha: true })
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/app/negocios/n1/notas")
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      body: '{"texto":"Entrega rápida."}',
    })
    responder({ removida: "a1" })
    await expect(apagarNota("n1", "a1")).resolves.toBeUndefined()
  })

  it("recusa do servidor chega como recusa", async () => {
    responder({ erro: "recusado" }, 403)
    await expect(publicarNota("n1", "Entrega rápida.")).rejects.toMatchObject({
      codigo: "recusado",
    })
  })
})

describe("formulário da ficha rica", () => {
  it.each([
    [2590, "R$ 25,90"],
    [0, "R$ 0,00"],
    [120000, "R$ 1.200,00"],
    [5, "R$ 0,05"],
  ])("preço %d aparece em BRL como %s", (centavos, texto) => {
    expect(precoEmReais(centavos)).toBe(texto)
  })

  it.each([
    ["25,90", 2590],
    ["R$ 25,90", 2590],
    ["80", 8000],
    ["1.200", 120000],
    ["1.200,5", 120050],
    ["0", 0],
    ["", null],
    ["   ", null],
    ["1.000.000", 100000000],
  ])("o texto %j vira %j centavos", (texto, esperado) => {
    expect(centavosDoTexto(texto)).toBe(esperado)
  })

  it.each(["abc", "25,999", "-5", "1.2.3", "10.00", "1.000.001", "25,90,1"])(
    "o texto %j não é preço",
    (texto) => {
      expect(centavosDoTexto(texto)).toBe("invalido")
      expect(validarPreco(texto)).not.toBeNull()
    },
  )

  it("o campo de edição mostra o preço em vírgula, e vazio sem preço", () => {
    expect(precoParaCampo(2590)).toBe("25,90")
    expect(precoParaCampo(null)).toBe("")
    expect(validarPreco("25,90")).toBeNull()
    expect(validarPreco("")).toBeNull()
  })

  it("bairros digitados viram lista sem vazios nem repetidos", () => {
    expect(bairrosDoTexto("Centro, Flores ;  Parque  10\n centro,, ")).toEqual([
      "Centro",
      "Flores",
      "Parque 10",
    ])
    expect(bairrosDoTexto("")).toEqual([])
  })

  it("valida horário e bairros na régua do banco", () => {
    expect(validarDetalhes("Seg a sex", "Centro, Flores")).toBeNull()
    expect(validarDetalhes("a".repeat(240), "")).toBeNull()
    expect(validarDetalhes("a".repeat(241), "")).toMatch(/240/)
    expect(
      validarDetalhes("", Array.from({ length: 21 }, (_, i) => `Bairro ${i}`).join(",")),
    ).toMatch(/20 bairros/)
    expect(validarDetalhes("", "Centro, x")).toMatch(/2 e 60/)
    expect(validarDetalhes("", "b".repeat(61))).toMatch(/2 e 60/)
  })

  it("valida a nota de 3 a 500 caracteres", () => {
    expect(validarNota("Entrega rápida.")).toBeNull()
    expect(validarNota("  ab  ")).not.toBeNull()
    expect(validarNota("x".repeat(501))).not.toBeNull()
  })

  it("a data da nota é só dia, mês e ano", () => {
    expect(dataDaNota("2026-11-30T12:00:00Z")).toBe("30 de nov. de 2026")
    expect(dataDaNota("lixo")).toBe("")
  })

  it("a falha da nota preserva o texto e diz o que fazer", () => {
    expect(mensagemDaNota(new FalhaDaApi("rede", 0))).toMatch(/texto continua aqui/)
    expect(
      mensagemDaNota(new FalhaDaApi("limite", 429, "limite", "Você já deixou três notas.")),
    ).toBe("Você já deixou três notas.")
    expect(mensagemDaNota(new FalhaDaApi("recusado", 403))).toMatch(/cidade do negócio/)
  })
})
