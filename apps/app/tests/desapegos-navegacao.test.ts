import { describe, expect, it, vi } from "vitest"
import { rotaPeloCaminho, rotaPorNome } from "@/lib/navegacao/rotas"
import { NOMES_DAS_33 } from "@/lib/navegacao/rotas-do-inventario"
import {
  FILTROS_DOS_DESAPEGOS_VAZIOS,
  type FiltrosDosDesapegos,
  urlDosDesapegos,
} from "@/src/desapegos/filtros-url"
import {
  abrirAnunciar,
  abrirAnuncio,
  abrirEdicaoDoAnuncio,
  aposEditarDesapego,
  aposPublicarDesapego,
  caminhoDaEdicaoDoAnuncio,
  caminhoDoAnuncio,
  destinoDeVolta,
  estadoComOrigem,
  irParaFiltrosDosDesapegos,
  LISTA_DE_DESAPEGOS,
  type OpcoesDeNavegacao,
  origemInterna,
  voltarDaTela,
} from "@/src/desapegos/navegacao"
import {
  chaveDaMemoriaDaLista,
  consumirLinhaDeOrigem,
  guardarLinhaDeOrigem,
  seletorDaLinha,
} from "@/src/desapegos/origem"
import { abaDoCaminho } from "@/src/navegacao/abas"
import { tituloDaPagina } from "@/src/navegacao/titulo"

const ESCOPO = "a".repeat(32)

function router(voltar = true) {
  const navegar = vi.fn(async (_opcoes: OpcoesDeNavegacao) => {})
  const back = vi.fn()
  return {
    rotador: { navigate: navegar, history: { back, canGoBack: () => voltar } },
    navegar,
    back,
  }
}

const ORIGEM = "/comunidade?aba=desapegos&categoria=casa_moveis"

describe("rotas novas do desapego no catálogo", () => {
  it("o catálogo reconhece publicar, o detalhe e a edição", () => {
    expect(rotaPorNome("anunciar")).toMatchObject({
      caminho: "/anunciar",
      titulo: "Anunciar desapego",
      dono: "comunidade",
      pai: "comunidade",
    })
    expect(rotaPorNome("editar-anuncio")).toMatchObject({
      caminho: "/anuncio/$id/editar",
      titulo: "Editar anúncio",
      dono: "comunidade",
      pai: "anuncio",
      parametro: "id",
    })
    expect(rotaPeloCaminho("/anunciar")?.nome).toBe("anunciar")
    expect(rotaPeloCaminho("/anuncio/abc")?.nome).toBe("anuncio")
    expect(rotaPeloCaminho("/anuncio/abc/editar")?.nome).toBe("editar-anuncio")
    expect(NOMES_DAS_33).not.toContain("anunciar")
    expect(NOMES_DAS_33).not.toContain("editar-anuncio")
    expect(abaDoCaminho("/anunciar")).toBe("comunidade")
    expect(abaDoCaminho("/anuncio/abc")).toBe("comunidade")
    expect(abaDoCaminho("/anuncio/abc/editar")).toBe("comunidade")
    expect(tituloDaPagina("/anunciar")).toBe("Anunciar desapego · Bivaque")
    expect(tituloDaPagina("/anuncio/abc/editar")).toBe("Editar anúncio · Bivaque")
    expect(caminhoDoAnuncio("a b")).toBe("/anuncio/a%20b")
    expect(caminhoDaEdicaoDoAnuncio("a b")).toBe("/anuncio/a%20b/editar")
  })
})

describe("origem e Voltar", () => {
  it("estadoComOrigem preserva o restante e limpa a marca antiga quando não é atualizada", () => {
    expect(estadoComOrigem({ outra: 1 }, ORIGEM)).toEqual({ outra: 1, origem: ORIGEM })
    expect(estadoComOrigem({ outra: 1 }, ORIGEM, true)).toEqual({
      outra: 1,
      origem: ORIGEM,
      origemAtualizada: true,
    })
    expect(estadoComOrigem({ origemAtualizada: true, outra: 1 }, ORIGEM)).toEqual({
      outra: 1,
      origem: ORIGEM,
    })
  })

  it("só endereços internos conhecidos servem de origem", () => {
    for (const origem of [
      "/comunidade",
      ORIGEM,
      "/anunciar",
      "/anuncio/abc",
      "/anuncio/abc/editar",
      "/anuncio/abc?x=1",
      "/cidade/abc",
    ]) {
      expect(origemInterna(origem)).toBe(true)
      expect(destinoDeVolta(origem, LISTA_DE_DESAPEGOS)).toBe(origem)
    }
    for (const origem of [
      undefined,
      7,
      "https://exemplo.test/anuncio/a",
      "//exemplo.test/anuncio/a",
      "/negocios",
      "/comunidadex",
      "/cidade/abc/outra",
      "/anuncio/abc/outra",
      "javascript:alert(1)",
    ]) {
      expect(origemInterna(origem)).toBe(false)
      expect(destinoDeVolta(origem, LISTA_DE_DESAPEGOS)).toBe(LISTA_DE_DESAPEGOS)
    }
  })

  it("Voltar usa o histórico quando a origem é interna; filtro atualizado vai direto", async () => {
    const comHistorico = router(true)
    expect(await voltarDaTela(comHistorico.rotador, ORIGEM, LISTA_DE_DESAPEGOS)).toBe("historico")
    expect(comHistorico.back).toHaveBeenCalledTimes(1)
    expect(comHistorico.navegar).not.toHaveBeenCalled()

    const atualizado = router(true)
    expect(await voltarDaTela(atualizado.rotador, ORIGEM, LISTA_DE_DESAPEGOS, true)).toBe("direto")
    expect(atualizado.back).not.toHaveBeenCalled()
    expect(atualizado.navegar).toHaveBeenCalledWith({ href: ORIGEM, replace: true })

    const semHistorico = router(false)
    expect(await voltarDaTela(semHistorico.rotador, ORIGEM, LISTA_DE_DESAPEGOS)).toBe("direto")
    expect(semHistorico.navegar).toHaveBeenCalledWith({ href: ORIGEM, replace: true })

    const direto = router(true)
    expect(await voltarDaTela(direto.rotador, undefined, LISTA_DE_DESAPEGOS)).toBe("direto")
    expect(direto.navegar).toHaveBeenCalledWith({
      href: LISTA_DE_DESAPEGOS,
      replace: true,
    })
  })

  it("abrir o anúncio guarda a origem; pela lateral usa replace", async () => {
    const navegar = vi.fn(async (_opcoes: OpcoesDeNavegacao) => {})
    await abrirAnuncio({ navegar, id: "abc", origem: ORIGEM })
    expect(navegar).toHaveBeenCalledTimes(1)
    const opcoes = navegar.mock.calls[0]?.[0] as {
      href: string
      replace?: boolean
      state: (anterior: unknown) => Record<string, unknown>
    }
    expect(opcoes.href).toBe("/anuncio/abc")
    expect(opcoes.replace).toBeUndefined()
    expect(opcoes.state({ anterior: 1 })).toEqual({ anterior: 1, origem: ORIGEM })

    await abrirAnuncio({ navegar, id: "abc", origem: ORIGEM, substituir: true })
    expect(navegar.mock.calls[1]?.[0]).toMatchObject({ href: "/anuncio/abc", replace: true })

    await abrirAnuncio({ navegar, id: "abc", origem: ORIGEM, substituir: true, atualizada: true })
    const lateral = navegar.mock.calls[2]?.[0] as {
      state: (anterior: unknown) => Record<string, unknown>
    }
    expect(lateral.state(undefined)).toEqual({ origem: ORIGEM, origemAtualizada: true })
  })

  it("publicar e editar guardam a origem válida, com fallback na lista", async () => {
    const navegar = vi.fn(async (_opcoes: OpcoesDeNavegacao) => {})
    await abrirAnunciar({ navegar, origem: ORIGEM })
    const abrir = navegar.mock.calls[0]?.[0] as {
      href: string
      state: (anterior: unknown) => Record<string, unknown>
    }
    expect(abrir.href).toBe("/anunciar")
    expect(abrir.state(undefined)).toEqual({ origem: ORIGEM })

    await abrirEdicaoDoAnuncio({ navegar, id: "abc", origem: undefined })
    const editar = navegar.mock.calls[1]?.[0] as {
      href: string
      state: (anterior: unknown) => Record<string, unknown>
    }
    expect(editar.href).toBe("/anuncio/abc/editar")
    expect(editar.state(undefined)).toEqual({ origem: LISTA_DE_DESAPEGOS })
  })

  it("trocar filtro na lista lateral atualiza a origem sem sair da rota", async () => {
    const navegar = vi.fn(async (_opcoes: OpcoesDeNavegacao) => {})
    const novos: FiltrosDosDesapegos = {
      ...FILTROS_DOS_DESAPEGOS_VAZIOS,
      categoria: "esporte",
    }
    await irParaFiltrosDosDesapegos({
      navegar,
      aoLado: true,
      caminho: "/anuncio/abc",
      novos,
    })
    const opcoes = navegar.mock.calls[0]?.[0] as {
      href: string
      replace: boolean
      state: (anterior: unknown) => Record<string, unknown>
    }
    expect(opcoes.href).toBe("/anuncio/abc")
    expect(opcoes.replace).toBe(true)
    expect(opcoes.state({ outra: 1 })).toEqual({
      outra: 1,
      origem: urlDosDesapegos(novos),
      origemAtualizada: true,
    })

    await irParaFiltrosDosDesapegos({
      navegar,
      aoLado: false,
      caminho: "/comunidade",
      novos,
    })
    expect(navegar.mock.calls[1]?.[0]).toEqual({
      href: urlDosDesapegos(novos),
      replace: true,
    })
  })

  it("depois de publicar só navega se a tela ainda está aberta", async () => {
    const navegar = vi.fn(async (_opcoes: OpcoesDeNavegacao) => {})
    expect(
      await aposPublicarDesapego({ navegar, id: "novo", origem: ORIGEM, aindaNaTela: false }),
    ).toBe("parado")
    expect(navegar).not.toHaveBeenCalled()
    expect(await aposPublicarDesapego({ navegar, id: "novo", origem: ORIGEM })).toBe("navegou")
    const opcoes = navegar.mock.calls[0]?.[0] as {
      href: string
      replace: boolean
      state: (anterior: unknown) => Record<string, unknown>
    }
    expect(opcoes.href).toBe("/anuncio/novo")
    expect(opcoes.replace).toBe(true)
    expect(opcoes.state(undefined)).toEqual({ origem: ORIGEM })
  })

  it("depois de editar volta ao detalhe anterior ou navega direto se não havia histórico", async () => {
    const navegar = vi.fn(async (_opcoes: OpcoesDeNavegacao) => {})
    const comHistorico = router(true)
    expect(
      await aposEditarDesapego({
        router: comHistorico.rotador,
        navegar,
        id: "abc",
        origem: ORIGEM,
      }),
    ).toBe("historico")
    expect(comHistorico.back).toHaveBeenCalledTimes(1)
    expect(navegar).not.toHaveBeenCalled()

    expect(
      await aposEditarDesapego({
        router: comHistorico.rotador,
        navegar,
        id: "abc",
        origem: ORIGEM,
        aindaNaTela: false,
      }),
    ).toBe("parado")
    expect(navegar).not.toHaveBeenCalled()

    const semOrigem = router(true)
    expect(
      await aposEditarDesapego({
        router: semOrigem.rotador,
        navegar,
        id: "abc",
        origem: undefined,
      }),
    ).toBe("direto")
    expect(semOrigem.back).not.toHaveBeenCalled()
    const opcoes = navegar.mock.calls[0]?.[0] as {
      href: string
      replace: boolean
      state: (anterior: unknown) => Record<string, unknown>
    }
    expect(opcoes.href).toBe("/anuncio/abc")
    expect(opcoes.replace).toBe(true)
    expect(opcoes.state(undefined)).toEqual({ origem: LISTA_DE_DESAPEGOS })
  })
})

describe("memória da linha de origem", () => {
  it("guarda o anúncio aberto e consome uma vez só, por conta e filtros", () => {
    const chave = chaveDaMemoriaDaLista(ESCOPO, { ...FILTROS_DOS_DESAPEGOS_VAZIOS, q: "sofá" })
    guardarLinhaDeOrigem(chave, "a1")
    expect(consumirLinhaDeOrigem(chave)).toBe("a1")
    expect(consumirLinhaDeOrigem(chave)).toBeNull()
    expect(
      consumirLinhaDeOrigem(
        chaveDaMemoriaDaLista(ESCOPO, { ...FILTROS_DOS_DESAPEGOS_VAZIOS, q: "mesa" }),
      ),
    ).toBeNull()
  })

  it("o seletor escapa aspas e barra do id", () => {
    expect(seletorDaLinha('a"b\\c')).toBe('[data-anuncio="a\\"b\\\\c"] button')
  })
})
