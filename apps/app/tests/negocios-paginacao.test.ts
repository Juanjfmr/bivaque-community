import { describe, expect, it } from "vitest"
import type { ListaDeNegocios, ResumoDoNegocio } from "../lib/dados/negocios"
import { anexarPagina } from "../src/negocios/Negocios"

// COLD-001: "Ver mais negócios" já apagou a lista uma vez (commit 479fd9787). A
// segunda página é anexada à primeira; o que a tela troca é só a continuação.
function item(id: string): ResumoDoNegocio {
  return {
    id,
    nome: `Negócio ${id}`,
    categoria: "pets",
    categoriaNome: "Pets",
    descricao: null,
    reivindicado: true,
    indicacoes: 0,
  }
}

describe("Ver mais negócios", () => {
  it("anexa a segunda página ao fim da primeira sem apagar o que já estava", () => {
    const primeira: ListaDeNegocios = {
      negocios: [item("a"), item("b")],
      categorias: [{ id: "pets", nome: "Pets" }],
      cidade: "Manaus",
      proximo: "cursor-1",
    }
    const segunda: ListaDeNegocios = {
      ...primeira,
      negocios: [item("c"), item("d")],
      proximo: null,
    }

    const juntas = anexarPagina(primeira, segunda)

    expect(juntas.negocios.map((negocio) => negocio.id)).toEqual(["a", "b", "c", "d"])
    expect(juntas.proximo).toBeNull()
    expect(juntas.cidade).toBe("Manaus")
    expect(juntas.categorias).toEqual(primeira.categorias)
  })
})
