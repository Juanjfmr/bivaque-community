import { buscaComFiltros, type FiltrosDeNegocios } from "./filtros"

/** Marca na entrada de histórico que a ficha foi aberta a partir da lista. */
export const ORIGEM_DA_LISTA = "lista"

export type OrigemDaFicha = Readonly<{ origem: typeof ORIGEM_DA_LISTA; linha: string }>

export function estadoDeOrigemDaLista(linha: string): OrigemDaFicha {
  return { origem: ORIGEM_DA_LISTA, linha }
}

export function estadoComOrigemDaLista(anterior: unknown, linha: string): Record<string, unknown> {
  const base =
    typeof anterior === "object" && anterior !== null ? (anterior as Record<string, unknown>) : {}
  return { ...base, ...estadoDeOrigemDaLista(linha) }
}

export function veioDaLista(estado: unknown): boolean {
  return (
    typeof estado === "object" &&
    estado !== null &&
    (estado as { origem?: unknown }).origem === ORIGEM_DA_LISTA
  )
}

/** Troca de ficha com a lista ao lado: mantém o resto do estado e só registra a nova linha. */
export function estadoComLinhaAcionada(anterior: unknown, linha: string): Record<string, unknown> {
  const base =
    typeof anterior === "object" && anterior !== null ? (anterior as Record<string, unknown>) : {}
  return { ...base, linha }
}

export function linhaDaOrigem(estado: unknown): string | null {
  if (typeof estado !== "object" || estado === null) return null
  const linha = (estado as { linha?: unknown }).linha
  return typeof linha === "string" && linha !== "" ? linha : null
}

/**
 * Volta pelo histórico quando a ficha veio da lista (sem criar entrada nova);
 * no acesso direto vai para o destino de retorno da aba Negócios.
 */
export function voltarDaFicha(opcoes: {
  estado: unknown
  voltarNoHistorico: () => void
  irParaNegocios: () => void
}): void {
  if (veioDaLista(opcoes.estado)) opcoes.voltarNoHistorico()
  else opcoes.irParaNegocios()
}

/**
 * Memória da lista por conta e recorte: a linha acionada (para o foco voltar)
 * e a rolagem (para a lista lateral nascer onde estava, não no topo).
 */
export type MemoriaDaLista = Readonly<{ linha: string | null; rolagem: number }>

const memorias = new Map<string, MemoriaDaLista>()

export function chaveDaMemoriaDaLista(escopo: string, filtros: FiltrosDeNegocios): string {
  return `${escopo}|${buscaComFiltros(filtros)}`
}

export function guardarOrigemDaLista(
  escopo: string,
  filtros: FiltrosDeNegocios,
  linha: string,
  rolagem: number,
): void {
  memorias.set(chaveDaMemoriaDaLista(escopo, filtros), {
    linha,
    rolagem: Math.max(0, rolagem),
  })
}

export function lerMemoriaDaLista(
  escopo: string,
  filtros: FiltrosDeNegocios,
): MemoriaDaLista | null {
  return memorias.get(chaveDaMemoriaDaLista(escopo, filtros)) ?? null
}

/** Devolve a linha a focar uma única vez por retorno à lista. */
export function consumirLinhaDeOrigem(escopo: string, filtros: FiltrosDeNegocios): string | null {
  const chave = chaveDaMemoriaDaLista(escopo, filtros)
  const memoria = memorias.get(chave)
  if (memoria === undefined || memoria.linha === null) return null
  memorias.set(chave, { ...memoria, linha: null })
  return memoria.linha
}

export function lerRolagemDaLista(escopo: string, filtros: FiltrosDeNegocios): number {
  return lerMemoriaDaLista(escopo, filtros)?.rolagem ?? 0
}

/** Devolve a rolagem guardada uma única vez; depois de lida, a memória fica zerada. */
export function consumirRolagemDaLista(escopo: string, filtros: FiltrosDeNegocios): number {
  const chave = chaveDaMemoriaDaLista(escopo, filtros)
  const memoria = memorias.get(chave)
  if (memoria === undefined || memoria.rolagem <= 0) return 0
  memorias.set(chave, { ...memoria, rolagem: 0 })
  return memoria.rolagem
}

/** Só um elemento com caixa na tela restaura rolagem; a lista lateral oculta não conta. */
export function elementoNaTela(el: { getClientRects(): ArrayLike<unknown> } | null): boolean {
  return el !== null && el.getClientRects().length > 0
}

export function deveRestaurarRolagem(opcoes: {
  temDados: boolean
  jaAplicada: boolean
  visivel: boolean
}): boolean {
  return opcoes.temDados && !opcoes.jaAplicada && opcoes.visivel
}

export function limparMemoriasDaLista(): void {
  memorias.clear()
}
