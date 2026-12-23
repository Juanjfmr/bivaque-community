import { buscaDoRoteador, type FiltrosDoGuia } from "./filtros"

/**
 * Memória da linha acionada, por conta e recorte: devolve o foco à linha da
 * lista quando o verbete fecha (celular e computador). Vive em memória, como a
 * origem da lista de Negócios.
 */
const memorias = new Map<string, string>()

export function chaveDaMemoria(escopo: string, filtros: FiltrosDoGuia): string {
  return `${escopo}|${JSON.stringify(buscaDoRoteador(filtros))}`
}

export function guardarLinhaDaOrigem(escopo: string, filtros: FiltrosDoGuia, linha: string): void {
  memorias.set(chaveDaMemoria(escopo, filtros), linha)
}

/** Devolve a linha a focar uma única vez por retorno à lista. */
export function consumirLinhaDaOrigem(escopo: string, filtros: FiltrosDoGuia): string | null {
  const chave = chaveDaMemoria(escopo, filtros)
  const linha = memorias.get(chave)
  if (linha === undefined) return null
  memorias.delete(chave)
  return linha
}

export function limparMemoriasDoGuia(): void {
  memorias.clear()
}
