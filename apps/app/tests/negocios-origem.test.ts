import { beforeEach, describe, expect, it, vi } from "vitest"
import { FILTROS_DE_NEGOCIOS_VAZIOS } from "@/src/negocios/filtros"
import { destinoDosFiltrosDaLista } from "@/src/negocios/navegacao"
import {
  consumirLinhaDeOrigem,
  consumirRolagemDaLista,
  deveRestaurarRolagem,
  elementoNaTela,
  estadoComLinhaAcionada,
  estadoComOrigemDaLista,
  estadoDeOrigemDaLista,
  guardarOrigemDaLista,
  lerMemoriaDaLista,
  lerRolagemDaLista,
  limparMemoriasDaLista,
  linhaDaOrigem,
  veioDaLista,
  voltarDaFicha,
} from "@/src/negocios/origem"

const CHAVE = "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60"

beforeEach(() => {
  limparMemoriasDaLista()
})

describe("origem da ficha na lista", () => {
  it("grava origem e linha acionada sem perder o resto do estado", () => {
    const estado = estadoComOrigemDaLista({ outra: 1 }, CHAVE)
    expect(estado).toMatchObject({ outra: 1, ...estadoDeOrigemDaLista(CHAVE) })
    expect(veioDaLista(estado)).toBe(true)
    expect(linhaDaOrigem(estado)).toBe(CHAVE)
  })

  it("acesso direto e estado torto não fingem origem na lista (negativo)", () => {
    expect(veioDaLista(undefined)).toBe(false)
    expect(veioDaLista(null)).toBe(false)
    expect(veioDaLista({ origem: "outra" })).toBe(false)
    expect(linhaDaOrigem({ origem: "lista", linha: 42 })).toBeNull()
    expect(linhaDaOrigem({ origem: "lista" })).toBeNull()
  })

  it("trocar de ficha ao lado da lista mantém a origem e só atualiza a linha", () => {
    const anterior = estadoComOrigemDaLista({}, "linha-antiga")
    const trocada = estadoComLinhaAcionada(anterior, "linha-nova")
    expect(veioDaLista(trocada)).toBe(true)
    expect(linhaDaOrigem(trocada)).toBe("linha-nova")
    const direta = estadoComLinhaAcionada({}, "linha-nova")
    expect(veioDaLista(direta)).toBe(false)
    expect(linhaDaOrigem(direta)).toBe("linha-nova")
  })

  it("volta pelo histórico quando veio da lista e pelo destino no acesso direto", () => {
    const voltarNoHistorico = vi.fn()
    const irParaNegocios = vi.fn()
    voltarDaFicha({
      estado: estadoDeOrigemDaLista(CHAVE),
      voltarNoHistorico,
      irParaNegocios,
    })
    expect(voltarNoHistorico).toHaveBeenCalledTimes(1)
    expect(irParaNegocios).not.toHaveBeenCalled()

    voltarDaFicha({ estado: {}, voltarNoHistorico, irParaNegocios })
    expect(voltarNoHistorico).toHaveBeenCalledTimes(1)
    expect(irParaNegocios).toHaveBeenCalledTimes(1)
  })
})

describe("memória da lista por conta e recorte", () => {
  it("guarda linha e rolagem, foca a linha uma vez e mantém a rolagem", () => {
    const filtros = { ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "chaveiro" }
    guardarOrigemDaLista("conta-a", filtros, CHAVE, 480)
    expect(lerRolagemDaLista("conta-a", filtros)).toBe(480)
    expect(lerMemoriaDaLista("conta-a", filtros)).toEqual({ linha: CHAVE, rolagem: 480 })
    expect(consumirLinhaDeOrigem("conta-a", filtros)).toBe(CHAVE)
    expect(consumirLinhaDeOrigem("conta-a", filtros)).toBeNull()
    expect(lerRolagemDaLista("conta-a", filtros)).toBe(480)
  })

  it("não vaza a memória para outra conta nem para outro recorte (negativo)", () => {
    const filtros = { ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "chaveiro" }
    guardarOrigemDaLista("conta-a", filtros, CHAVE, 300)
    expect(consumirLinhaDeOrigem("conta-b", filtros)).toBeNull()
    expect(lerRolagemDaLista("conta-b", filtros)).toBe(0)
    const outroRecorte = { ...filtros, salvo: true }
    expect(consumirLinhaDeOrigem("conta-a", outroRecorte)).toBeNull()
    expect(lerRolagemDaLista("conta-a", outroRecorte)).toBe(0)
    expect(consumirLinhaDeOrigem("conta-a", filtros)).toBe(CHAVE)
  })
})

describe("rolagem da lista: uma vez, visível e zerada depois de lida", () => {
  it("a rolagem é devolvida uma vez e zera, sem apagar a linha", () => {
    const filtros = FILTROS_DE_NEGOCIOS_VAZIOS
    guardarOrigemDaLista("conta-a", filtros, CHAVE, 480)
    expect(consumirRolagemDaLista("conta-a", filtros)).toBe(480)
    expect(consumirRolagemDaLista("conta-a", filtros)).toBe(0)
    expect(consumirLinhaDeOrigem("conta-a", filtros)).toBe(CHAVE)
    expect(lerMemoriaDaLista("conta-a", filtros)).toEqual({ linha: null, rolagem: 0 })
  })

  it("outra conta ou outro recorte não recebem a rolagem", () => {
    const filtros = FILTROS_DE_NEGOCIOS_VAZIOS
    guardarOrigemDaLista("conta-a", filtros, CHAVE, 200)
    expect(consumirRolagemDaLista("conta-b", filtros)).toBe(0)
    expect(consumirRolagemDaLista("conta-a", { ...filtros, salvo: true })).toBe(0)
    expect(consumirRolagemDaLista("conta-a", filtros)).toBe(200)
  })

  it("lista oculta no celular não restaura rolagem; só visível restaura", () => {
    expect(deveRestaurarRolagem({ temDados: true, jaAplicada: false, visivel: false })).toBe(false)
    expect(deveRestaurarRolagem({ temDados: true, jaAplicada: false, visivel: true })).toBe(true)
    expect(deveRestaurarRolagem({ temDados: true, jaAplicada: true, visivel: true })).toBe(false)
    expect(deveRestaurarRolagem({ temDados: false, jaAplicada: false, visivel: true })).toBe(false)
  })

  it("elemento sem caixa na tela não conta como visível (negativo)", () => {
    expect(elementoNaTela(null)).toBe(false)
    expect(elementoNaTela({ getClientRects: () => ({ length: 0 }) })).toBe(false)
    expect(elementoNaTela({ getClientRects: () => ({ length: 2 }) })).toBe(true)
  })
})

describe("troca de filtro ao lado da ficha", () => {
  it("ao lado preserva o estado da entrada e mantém a busca", () => {
    const anterior = { origem: "lista", linha: CHAVE }
    const destino = destinoDosFiltrosDaLista({
      pathname: `/negocio/${CHAVE}`,
      filtros: { ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "chaveiro", salvo: true },
      aoLado: true,
    })
    expect(destino.to).toBe(`/negocio/${CHAVE}`)
    expect(destino.replace).toBe(true)
    expect(destino.search).toEqual({ q: "chaveiro", salvo: true })
    expect(destino.state?.(anterior)).toEqual(anterior)
    expect(destino.state?.(undefined)).toEqual({})
  })

  it("na lista principal não inventa estado", () => {
    const destino = destinoDosFiltrosDaLista({
      pathname: "/negocios",
      filtros: { ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "chaveiro" },
      aoLado: false,
    })
    expect("state" in destino).toBe(false)
    expect(destino.search).toEqual({ q: "chaveiro" })
  })
})
