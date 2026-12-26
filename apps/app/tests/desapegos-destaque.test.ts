import { describe, expect, it } from "vitest"
import type { AnuncioDaLista } from "@/lib/dados/mercado"
import { anuncioPertoDeCasa, idsNaOrdemDaGrade } from "@/src/desapegos/anuncio"
import { FILTROS_DOS_DESAPEGOS_VAZIOS, type FiltrosDosDesapegos } from "@/src/desapegos/filtros-url"

function anuncio(id: string, bairro: string | null): AnuncioDaLista {
  return {
    id,
    tipo: "item",
    titulo: `Item ${id}`,
    descricao: null,
    precoCents: 1000,
    deal: null,
    bairro,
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
    salvo: false,
    criadoEm: null,
    localizacaoPublica: null,
    cep: null,
    retirada: null,
    disponivelAte: null,
    naListaAte: null,
    pagamento: null,
    mexidoEm: null,
    doado: false,
  }
}

const anuncios = [anuncio("a", "Centro"), anuncio("b", "Flores")]

describe("destaque perto de você na grade", () => {
  it("escolhe o primeiro anúncio do bairro da conta na lista inteira", () => {
    expect(anuncioPertoDeCasa(anuncios, "Flores", FILTROS_DOS_DESAPEGOS_VAZIOS)?.id).toBe("b")
  })

  it("sem bairro da conta não destaca (negativo)", () => {
    expect(anuncioPertoDeCasa(anuncios, null, FILTROS_DOS_DESAPEGOS_VAZIOS)).toBeNull()
    expect(anuncioPertoDeCasa(anuncios, "  ", FILTROS_DOS_DESAPEGOS_VAZIOS)).toBeNull()
  })

  it("com busca, filtro ou ordem trocada não destaca (negativo)", () => {
    const casos: FiltrosDosDesapegos[] = [
      { ...FILTROS_DOS_DESAPEGOS_VAZIOS, q: "sofá" },
      { ...FILTROS_DOS_DESAPEGOS_VAZIOS, somenteDoacao: true },
      { ...FILTROS_DOS_DESAPEGOS_VAZIOS, categoria: "eletronicos" },
      { ...FILTROS_DOS_DESAPEGOS_VAZIOS, ordem: "price_asc" },
    ]
    for (const filtros of casos) {
      expect(anuncioPertoDeCasa(anuncios, "Flores", filtros)).toBeNull()
    }
  })

  it("sem anúncio no bairro da conta não há destaque", () => {
    expect(anuncioPertoDeCasa(anuncios, "Aparecida", FILTROS_DOS_DESAPEGOS_VAZIOS)).toBeNull()
  })

  it("as setas seguem a ordem visual: destaque na frente, o resto como veio", () => {
    expect(idsNaOrdemDaGrade(anuncios, anuncios[1] ?? null)).toEqual(["b", "a"])
  })

  it("sem destaque a ordem continua a da lista (negativo)", () => {
    expect(idsNaOrdemDaGrade(anuncios, null)).toEqual(["a", "b"])
  })
})
