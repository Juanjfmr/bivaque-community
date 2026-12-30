import { QueryClient } from "@tanstack/react-query"
import { describe, expect, it } from "vitest"
import type { InicioDaCidade } from "@/lib/dados/inicio"
import {
  bairroConfirmado,
  chaveDoInicio,
  dadosAnterioresDaConta,
  erroDoInicio,
  inicioConfirmado,
  juntarInicio,
  recorteMudou,
} from "@/src/inicio/consulta"

function pagina(partes: Partial<InicioDaCidade>): InicioDaCidade {
  return {
    cidade: "Manaus",
    perguntas: [],
    eventos: [],
    anuncios: [],
    negocios: [],
    totalDeNegocios: null,
    negociosDoBairro: null,
    grupos: [],
    proximo: null,
    lente: "cidade",
    bairro: null,
    chegada: null,
    ...partes,
  }
}

describe("chave do Início", () => {
  it("separa a conta e a lente no cache", () => {
    expect(chaveDoInicio("conta-a", "cidade")).not.toEqual(chaveDoInicio("conta-b", "cidade"))
    expect(chaveDoInicio("conta-a", "cidade")).not.toEqual(chaveDoInicio("conta-a", "bairro"))
    expect(chaveDoInicio("conta-a", "cidade")).toEqual(chaveDoInicio("conta-a", "cidade"))
  })
})

describe("troca de lente sem apagar a tela", () => {
  const anterior = { pages: [pagina({ cidade: "Manaus" })] }

  it("mantém os dados anteriores da mesma conta enquanto a lente nova carrega", () => {
    expect(
      dadosAnterioresDaConta(anterior, { queryKey: chaveDoInicio("conta-a", "cidade") }, "conta-a"),
    ).toBe(anterior)
  })

  it("nunca empresta dado de outra conta (negativo)", () => {
    expect(
      dadosAnterioresDaConta(anterior, { queryKey: chaveDoInicio("conta-a", "cidade") }, "conta-b"),
    ).toBeUndefined()
    expect(dadosAnterioresDaConta(anterior, undefined, "conta-a")).toBeUndefined()
    expect(
      dadosAnterioresDaConta(
        undefined,
        { queryKey: chaveDoInicio("conta-a", "cidade") },
        "conta-a",
      ),
    ).toBeUndefined()
  })
})

describe("erro das páginas do Início", () => {
  it("erro ao carregar a próxima página é de página, nunca troca a tela", () => {
    expect(erroDoInicio(true, { isError: true, isFetchNextPageError: true })).toBe("pagina")
    expect(erroDoInicio(false, { isError: true, isFetchNextPageError: true })).toBe("pagina")
  })

  it("erro da primeira página, sem dados, ocupa a tela", () => {
    expect(erroDoInicio(false, { isError: true, isFetchNextPageError: false })).toBe("geral")
    expect(erroDoInicio(true, { isError: true, isFetchNextPageError: false })).toBeNull()
    expect(erroDoInicio(true, { isError: false, isFetchNextPageError: false })).toBeNull()
  })
})

describe("páginas do Início", () => {
  function primeiraPagina(): InicioDaCidade {
    return pagina({
      perguntas: [
        { id: "p1", title: "Escola", respostas: 0, resolvida: false, criadaEm: null, grupo: null },
      ],
      eventos: [{ id: "e1", title: "Café", local: null, comecaEm: null }],
      anuncios: [
        { id: "a1", title: "Berço", tipo: "item", precoCentavos: 100, bairro: null, foto: null },
      ],
      negocios: [{ id: "n1", nome: "Loja", categoria: "pets" }],
      grupos: [{ id: "g1", nome: "Vizinhos", membros: 2 }],
      proximo: 2,
      chegada: { data: "2026-12-30" },
      lente: "bairro",
      bairro: "Centro",
    })
  }

  function segundaPagina(): InicioDaCidade {
    return pagina({
      perguntas: [
        { id: "p1", title: "Escola", respostas: 0, resolvida: false, criadaEm: null, grupo: null },
        { id: "p2", title: "Creche", respostas: 1, resolvida: false, criadaEm: null, grupo: null },
      ],
      eventos: [
        { id: "e1", title: "Café", local: null, comecaEm: null },
        { id: "e2", title: "Feira", local: null, comecaEm: null },
      ],
      anuncios: [
        { id: "a1", title: "Berço", tipo: "item", precoCentavos: 100, bairro: null, foto: null },
        { id: "a2", title: "Sofá", tipo: "item", precoCentavos: null, bairro: null, foto: null },
      ],
      proximo: null,
      lente: "bairro",
      bairro: "Centro",
    })
  }

  it("junta as páginas do mesmo recorte sem duplicar item e guarda o próximo número", () => {
    const primeira = primeiraPagina()
    const segunda = segundaPagina()

    const dados = juntarInicio([primeira, segunda])
    expect(dados?.perguntas.map((p) => p.id)).toEqual(["p1", "p2"])
    expect(dados?.eventos.map((e) => e.id)).toEqual(["e1", "e2"])
    expect(dados?.anuncios.map((a) => a.id)).toEqual(["a1", "a2"])
    expect(dados?.negocios.map((n) => n.id)).toEqual(["n1"])
    expect(dados?.grupos.map((g) => g.id)).toEqual(["g1"])
    expect(dados?.proximo).toBeNull()
    expect(dados?.lente).toBe("bairro")
    expect(dados?.bairro).toBe("Centro")
    expect(dados?.chegada).toEqual({ data: "2026-12-30" })
    expect(recorteMudou([primeira, segunda])).toBe(false)
  })

  it("página seguinte com outra lente ou outro bairro não é juntada: fica só a página 1", () => {
    const primeira = primeiraPagina()
    const semBairro = { ...segundaPagina(), lente: "cidade" as const, bairro: null }
    const outroBairro = { ...segundaPagina(), bairro: "Flores" }

    for (const segunda of [semBairro, outroBairro]) {
      const dados = juntarInicio([primeira, segunda])
      expect(dados?.perguntas.map((p) => p.id)).toEqual(["p1"])
      expect(dados?.eventos.map((e) => e.id)).toEqual(["e1"])
      expect(dados?.anuncios.map((a) => a.id)).toEqual(["a1"])
      expect(dados?.proximo).toBe(2)
      expect(dados?.lente).toBe("bairro")
      expect(dados?.bairro).toBe("Centro")
      expect(recorteMudou([primeira, segunda])).toBe(true)
    }
  })

  it("sem página não há Início inventado (negativo)", () => {
    expect(juntarInicio([])).toBeNull()
    expect(recorteMudou([])).toBe(false)
  })
})

describe("último bairro confirmado da conta", () => {
  it("lê o bairro da consulta que já carregou e não empresta de outra conta", () => {
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDoInicio("conta-a", "cidade"), {
      pages: [pagina({ bairro: "Centro" })],
      pageParams: [1],
    })
    expect(bairroConfirmado(cliente, "conta-a")).toBe("Centro")
    expect(bairroConfirmado(cliente, "conta-b")).toBeNull()
    expect(inicioConfirmado(cliente, "conta-a")?.cidade).toBe("Manaus")
    expect(inicioConfirmado(cliente, "conta-b")).toBeNull()
  })
})
