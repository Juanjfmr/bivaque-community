import { QueryClient } from "@tanstack/react-query"
import { describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { AnuncioDetalhado, ListaDoMercado } from "@/lib/dados/mercado"
import { chaveDaLista, chaveDoAnuncio } from "@/src/desapegos/consulta"
import { FILTROS_DOS_DESAPEGOS_VAZIOS } from "@/src/desapegos/filtros-url"
import { alternarSalvoDoAnuncio, salvoDoAnuncioEmCurso } from "@/src/desapegos/salvar"
import { atualizarSituacaoNoCache } from "@/src/desapegos/situacao"
import type { NovoAviso } from "@/src/ds"

const CONTA_A = "a".repeat(32)
const CONTA_B = "b".repeat(32)

function anuncio(id: string, salvo: boolean): AnuncioDetalhado {
  return {
    id,
    tipo: "item",
    titulo: `Anúncio ${id}`,
    descricao: "Descrição",
    precoCents: 25_000,
    deal: null,
    bairro: "Centro",
    cidade: "Manaus",
    status: "active",
    mesDaMudanca: null,
    condicao: "used",
    categoria: "casa_moveis",
    quartos: null,
    tipoImovel: null,
    areaM2: null,
    condoFeeCents: null,
    foto: null,
    salvo,
    criadoEm: "2026-12-20T12:00:00.000Z",
    localizacaoPublica: "aproximada",
    cep: null,
    retirada: null,
    disponivelAte: null,
    naListaAte: null,
    pagamento: null,
    mexidoEm: null,
    doado: false,
    endereco: null,
    donoNome: null,
    donoId: null,
    fotos: [],
    fotosDoDono: [],
    meu: false,
  }
}

function pagina(anuncios: readonly AnuncioDetalhado[]): ListaDoMercado {
  return { anuncios, proximo: null, cidade: "Manaus" }
}

function prepararCache(cliente: QueryClient, escopo: string, id: string, salvo: boolean) {
  cliente.setQueryData(chaveDaLista(escopo, FILTROS_DOS_DESAPEGOS_VAZIOS), {
    pages: [pagina([anuncio(id, salvo), anuncio("outro", salvo)])],
    pageParams: [null],
  })
  cliente.setQueryData(chaveDoAnuncio(escopo, id), anuncio(id, salvo))
}

function gravacaoRetida() {
  const pendentes = new Map<
    string,
    { resolver: (valor: unknown) => void; rejeitar: (falha: unknown) => void }
  >()
  const chamadas: string[] = []
  return {
    chamadas,
    gravar(id: string, salvo: boolean) {
      const chave = `${id}:${String(salvo)}`
      chamadas.push(chave)
      return new Promise<unknown>((resolver, rejeitar) => {
        pendentes.set(chave, { resolver, rejeitar })
      })
    },
    liberar(chave: string, falha?: unknown) {
      const pendente = pendentes.get(chave)
      if (pendente === undefined) return
      pendentes.delete(chave)
      if (falha === undefined) pendente.resolver(true)
      else pendente.rejeitar(falha)
    },
  }
}

describe("salvar desapego com QueryClient real", () => {
  it("uma trava por conta e anúncio: o segundo toque é ignorado e só grava uma vez", async () => {
    const cliente = new QueryClient()
    prepararCache(cliente, CONTA_A, "a1", false)
    const gravacao = gravacaoRetida()
    const avisos: NovoAviso[] = []
    const opcoes = {
      cliente,
      escopo: CONTA_A,
      id: "a1",
      salvoAtual: false,
      avisar: (aviso: NovoAviso) => avisos.push(aviso),
      gravar: (id: string, salvo: boolean) => gravacao.gravar(id, salvo),
    }
    const primeiro = alternarSalvoDoAnuncio(opcoes)
    const segundo = await alternarSalvoDoAnuncio(opcoes)
    expect(segundo).toEqual({ tipo: "ignorado" })
    expect(salvoDoAnuncioEmCurso(CONTA_A, "a1")).toBe(true)
    await vi.waitFor(() => expect(gravacao.chamadas).toEqual(["a1:true"]))
    const detalhe = cliente.getQueryData<AnuncioDetalhado>(chaveDoAnuncio(CONTA_A, "a1"))
    expect(detalhe?.salvo).toBe(true)
    const lista = cliente.getQueryData<{
      pages: readonly ListaDoMercado[]
    }>(chaveDaLista(CONTA_A, FILTROS_DOS_DESAPEGOS_VAZIOS))
    expect(lista?.pages[0]?.anuncios.map((item) => [item.id, item.salvo])).toEqual([
      ["a1", true],
      ["outro", false],
    ])

    gravacao.liberar("a1:true")
    expect(await primeiro).toEqual({ tipo: "sucesso" })
    expect(salvoDoAnuncioEmCurso(CONTA_A, "a1")).toBe(false)
    expect(avisos[0]?.texto).toContain("salvo")
    expect(typeof avisos[0]?.desfazer).toBe("function")
    const consulta = cliente.getQueryCache().find({ queryKey: chaveDoAnuncio(CONTA_A, "a1") })
    expect(consulta?.state.isInvalidated).toBe(true)
  })

  it("Desfazer grava o estado anterior de verdade", async () => {
    const cliente = new QueryClient()
    prepararCache(cliente, CONTA_A, "a1", false)
    const gravacao = gravacaoRetida()
    const avisos: NovoAviso[] = []
    const primeiro = alternarSalvoDoAnuncio({
      cliente,
      escopo: CONTA_A,
      id: "a1",
      salvoAtual: false,
      avisar: (aviso) => avisos.push(aviso),
      gravar: (id, salvo) => gravacao.gravar(id, salvo),
    })
    await vi.waitFor(() => expect(gravacao.chamadas).toEqual(["a1:true"]))
    gravacao.liberar("a1:true")
    await primeiro
    avisos[0]?.desfazer?.()
    await vi.waitFor(() => expect(gravacao.chamadas).toEqual(["a1:true", "a1:false"]))
    expect(cliente.getQueryData<AnuncioDetalhado>(chaveDoAnuncio(CONTA_A, "a1"))?.salvo).toBe(false)
    gravacao.liberar("a1:false")
    await vi.waitFor(() => expect(salvoDoAnuncioEmCurso(CONTA_A, "a1")).toBe(false))
  })

  it("contas e anúncios diferentes gravam em paralelo; recusa reverte e avisa", async () => {
    const cliente = new QueryClient()
    prepararCache(cliente, CONTA_A, "a1", false)
    prepararCache(cliente, CONTA_A, "a2", false)
    prepararCache(cliente, CONTA_B, "a1", false)
    const gravacao = gravacaoRetida()
    const avisos: NovoAviso[] = []
    const avisar = (aviso: NovoAviso) => avisos.push(aviso)

    const a = alternarSalvoDoAnuncio({
      cliente,
      escopo: CONTA_A,
      id: "a1",
      salvoAtual: false,
      avisar,
      gravar: (id, salvo) => gravacao.gravar(`A:${id}`, salvo),
    })
    const b = alternarSalvoDoAnuncio({
      cliente,
      escopo: CONTA_A,
      id: "a2",
      salvoAtual: false,
      avisar,
      gravar: (id, salvo) => gravacao.gravar(`A:${id}`, salvo),
    })
    const c = alternarSalvoDoAnuncio({
      cliente,
      escopo: CONTA_B,
      id: "a1",
      salvoAtual: false,
      avisar,
      gravar: (id, salvo) => gravacao.gravar(`B:${id}`, salvo),
    })
    await vi.waitFor(() => expect(gravacao.chamadas).toHaveLength(3))
    gravacao.liberar("A:a1:true", new FalhaDaApi("rede", 0))
    gravacao.liberar("A:a2:true")
    gravacao.liberar("B:a1:true")
    expect(await a).toEqual({
      tipo: "recusa",
      mensagem: "Sem conexão. Confira a internet e tente de novo.",
    })
    expect(await b).toEqual({ tipo: "sucesso" })
    expect(await c).toEqual({ tipo: "sucesso" })
    expect(cliente.getQueryData<AnuncioDetalhado>(chaveDoAnuncio(CONTA_A, "a1"))?.salvo).toBe(false)
    expect(cliente.getQueryData<AnuncioDetalhado>(chaveDoAnuncio(CONTA_A, "a2"))?.salvo).toBe(true)
    expect(avisos.some((aviso) => aviso.tipo === "erro")).toBe(true)
  })

  it("atualizar a situação no cache deriva doado de vendido com preço zero", () => {
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDoAnuncio(CONTA_A, "a1"), anuncio("a1", false))
    atualizarSituacaoNoCache(cliente, CONTA_A, "a1", "sold", 0)
    expect(cliente.getQueryData<AnuncioDetalhado>(chaveDoAnuncio(CONTA_A, "a1"))).toMatchObject({
      status: "sold",
      doado: true,
    })
    atualizarSituacaoNoCache(cliente, CONTA_A, "a1", "sold", 5000)
    expect(cliente.getQueryData<AnuncioDetalhado>(chaveDoAnuncio(CONTA_A, "a1"))).toMatchObject({
      status: "sold",
      doado: false,
    })
    atualizarSituacaoNoCache(cliente, CONTA_A, "a1", "paused", 0)
    expect(cliente.getQueryData<AnuncioDetalhado>(chaveDoAnuncio(CONTA_A, "a1"))).toMatchObject({
      status: "paused",
      doado: false,
    })
    expect(cliente.getQueryData(chaveDoAnuncio(CONTA_A, "outro"))).toBeUndefined()
  })
})
