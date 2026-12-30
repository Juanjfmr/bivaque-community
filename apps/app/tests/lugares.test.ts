import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { lerLugar, lerLugares } from "@/lib/dados/lugares"
import { caminhoDosLugares, FILTROS_VAZIOS, filtrosDaUrl } from "@/src/lugares/navegacao"
import { destinoDeVoltaDaPergunta } from "@/src/perguntas/filtros"
import { rotaDaGuarda } from "@/src/sessao/guarda"

const local = {
  id: "l",
  kind: "school",
  name: "Escola Exemplo",
  service_type: "Escola municipal",
  specialties: ["Creche"],
  neighborhood: "Centro",
  source: "Lista pública de teste",
}

function responder(corpo: object) {
  const pedir = vi.fn(async (_url: string) => new Response(JSON.stringify(corpo)))
  vi.stubGlobal("fetch", pedir)
  return () => String(pedir.mock.calls[0]?.[0])
}

afterEach(() => vi.unstubAllGlobals())

describe("endereço da lista de lugares", () => {
  it("guarda só o filtro ligado e lê de volta o mesmo", () => {
    const filtros = { ...FILTROS_VAZIOS, area: "saude", q: "42", publica: true } as const
    expect(caminhoDosLugares(filtros)).toBe("/lugares?area=saude&q=42&publica=1")
    expect(filtrosDaUrl("?area=saude&q=42&publica=1")).toEqual(filtros)
    expect(caminhoDosLugares({})).toBe("/lugares")
  })
  it("área desconhecida fica de fora (negativo)", () => {
    expect(filtrosDaUrl("?area=quartel&publica=sim")).toEqual(FILTROS_VAZIOS)
  })
  it("a pergunta volta para o lugar de onde saiu, e só para endereço do app", () => {
    const lugar = "/lugar/a0000000-0000-4000-8000-000000000001"
    expect(destinoDeVoltaDaPergunta(lugar)).toBe(lugar)
    expect(destinoDeVoltaDaPergunta("/lugares?area=saude")).toBe("/lugares?area=saude")
    expect(destinoDeVoltaDaPergunta("/lugar/../entrar")).toBe("/comunidade")
  })
  it("lista e página passam pela guarda de quem tem conta", () => {
    expect(rotaDaGuarda("/lugares")).toBe("inicio")
    expect(rotaDaGuarda("/lugar/x")).toBe("inicio")
  })
})

describe("leitura dos lugares", () => {
  it("pede a página com os filtros e devolve as opções com contagem", async () => {
    const url = responder({
      cidade: "Manaus",
      bairro: null,
      total: 31,
      so_escolas: true,
      locais: [local],
      especialidades: [["Creche", 31]],
      bairros: [["Centro", 2]],
      proximo: null,
    })
    const pagina = await lerLugares({ ...FILTROS_VAZIOS, area: "escolas" }, { pagina: 2 })
    expect(url()).toContain("/api/app/lugares?area=escolas&pagina=2")
    expect(pagina).toMatchObject({ total: 31, soEscolas: true, especialidades: [["Creche", 31]] })
    expect(pagina.lugares[0]).toMatchObject({ area: "school", sus: false })
  })
  it("resposta torta é falha, nunca lista vazia (negativo)", async () => {
    responder({ cidade: "Manaus", total: 1 })
    await expect(lerLugares(FILTROS_VAZIOS)).rejects.toBeInstanceOf(FalhaDaApi)
  })
  it("a página traz endereço, telefone, fonte e a data dela", async () => {
    responder({
      cidade: "Manaus",
      lugar: { ...local, address: "Rua Inventada, 1", phone: "", source_date: "2026-12-22" },
    })
    expect(await lerLugar("l")).toMatchObject({
      cidade: "Manaus",
      lugar: { endereco: "Rua Inventada, 1", telefone: null, publica: false, data: "2026-12-22" },
    })
  })
  it("lugar sem endereço, ou servidor sem o campo, vira nulo (negativo)", async () => {
    responder({ cidade: "Manaus", lugar: { ...local, source_date: "2026-12-22" } })
    expect((await lerLugar("l")).lugar.endereco).toBeNull()
  })
})
