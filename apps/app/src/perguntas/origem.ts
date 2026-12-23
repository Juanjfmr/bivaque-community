import { type FiltrosDaComunidade, urlDaComunidade } from "./filtros"

/**
 * Memória da lista por conta e recorte: qual pergunta foi aberta, para o foco
 * voltar à linha dela quando a pessoa retorna. O recorte é o endereço da lista,
 * o mesmo que os filtros leem ao voltar.
 */

const linhas = new Map<string, string>()

export function chaveDaMemoriaDaLista(escopo: string, filtros: FiltrosDaComunidade): string {
  return `${escopo}|${urlDaComunidade(filtros)}`
}

export function guardarLinhaDeOrigem(chave: string, perguntaId: string): void {
  linhas.set(chave, perguntaId)
}

/** Devolve a pergunta a focar uma única vez por retorno à lista. */
export function consumirLinhaDeOrigem(chave: string): string | null {
  const linha = linhas.get(chave)
  if (linha === undefined) return null
  linhas.delete(chave)
  return linha
}

export function seletorDaLinha(perguntaId: string): string {
  const seguro = perguntaId.replace(/["\\]/g, "\\$&")
  return `[data-pergunta="${seguro}"] button`
}
