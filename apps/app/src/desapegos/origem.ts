import { type FiltrosDosDesapegos, urlDosDesapegos } from "./filtros-url"

/**
 * Memória da lista por conta e recorte: qual anúncio foi aberto, para o foco
 * voltar à linha dele quando a pessoa retorna da página do anúncio.
 */

const linhas = new Map<string, string>()

export function chaveDaMemoriaDaLista(escopo: string, filtros: FiltrosDosDesapegos): string {
  return `${escopo}|${urlDosDesapegos(filtros)}`
}

export function guardarLinhaDeOrigem(chave: string, anuncioId: string): void {
  linhas.set(chave, anuncioId)
}

/** Devolve o anúncio a focar uma única vez por retorno à lista. */
export function consumirLinhaDeOrigem(chave: string): string | null {
  const linha = linhas.get(chave)
  if (linha === undefined) return null
  linhas.delete(chave)
  return linha
}

export function seletorDaLinha(anuncioId: string): string {
  const seguro = anuncioId.replace(/["\\]/g, "\\$&")
  return `[data-anuncio="${seguro}"] button`
}
