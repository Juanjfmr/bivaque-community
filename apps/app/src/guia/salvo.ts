import type { GuiaDaCidade, VerbeteDoGuia } from "@/lib/dados/guia"

/** Dados de lista que o cache infinito guarda para o Guia. */
export type DadosDaListaDoGuia = Readonly<{
  pages: readonly GuiaDaCidade[]
  pageParams?: readonly unknown[]
}>

function atualizarPagina(pagina: GuiaDaCidade, id: string, salvo: boolean): GuiaDaCidade {
  return {
    ...pagina,
    entradas: pagina.entradas.map((entrada) =>
      entrada.id === id ? { ...entrada, salvo } : entrada,
    ),
  }
}

/** Atualiza o marcador em todas as páginas carregadas da lista do Guia. */
export function atualizarPaginas(
  dados: DadosDaListaDoGuia,
  id: string,
  salvo: boolean,
): DadosDaListaDoGuia {
  return { ...dados, pages: dados.pages.map((pagina) => atualizarPagina(pagina, id, salvo)) }
}

export function atualizarVerbete(
  verbete: VerbeteDoGuia,
  id: string,
  salvo: boolean,
): VerbeteDoGuia {
  return verbete.entrada.id === id
    ? { ...verbete, entrada: { ...verbete.entrada, salvo } }
    : verbete
}

export function avisoDoSalvo(salvo: boolean): string {
  return salvo ? "Referência salva" : "Removida dos salvos"
}

/** A trava é por conta e referência: lista e verbete compartilham a mesma chave. */
export function chaveDoSalvo(escopo: string, id: string): string {
  return `guia-salvo:${escopo}:${id}`
}
