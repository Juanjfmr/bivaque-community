/** O item que as setas alcançam a partir do aberto; `null` quando não muda. */
export function proximoItemDaLista(
  ids: readonly string[],
  atual: string,
  tecla: string,
): string | null {
  if (ids.length === 0) return null
  if (tecla !== "ArrowDown" && tecla !== "ArrowUp") return null
  const i = ids.indexOf(atual)
  const alvo = Math.max(0, Math.min(ids.length - 1, i + (tecla === "ArrowDown" ? 1 : -1)))
  const id = ids[alvo]
  return id === undefined || id === atual ? null : id
}

export type PedidoDaTeclaDaLista = Readonly<{
  tecla: string
  ids: readonly string[]
  atual: string
  podeFechar: boolean
  digitando: boolean
  ocupado: boolean
  /** O foco está no body ou dentro da coluna da lista. */
  naColunaDaLista: boolean
  /** Há campo ou formulário com conteúdo no detalhe. */
  temMudancaNoDetalhe: boolean
}>

export type AcaoDaTeclaDaLista =
  | Readonly<{ tipo: "fechar" }>
  | Readonly<{ tipo: "escolher"; id: string }>
  | null

/**
 * Decide o que a seta ou o Esc fazem na lista com detalhe ao lado. Esc e setas
 * nunca descartam texto de um formulário do detalhe; seta só troca o item com
 * o foco no body ou na coluna da lista.
 */
export function acaoDaTeclaDaLista(pedido: PedidoDaTeclaDaLista): AcaoDaTeclaDaLista {
  if (pedido.ocupado) return null
  if (pedido.tecla === "Escape") {
    if (!pedido.podeFechar || pedido.digitando || pedido.temMudancaNoDetalhe) return null
    return { tipo: "fechar" }
  }
  if (pedido.digitando || pedido.temMudancaNoDetalhe || !pedido.naColunaDaLista) return null
  const id = proximoItemDaLista(pedido.ids, pedido.atual, pedido.tecla)
  return id === null ? null : { tipo: "escolher", id }
}

/* Troca de item pela seta: o foco fica na linha da lista, não no título do detalhe. */
let focoNaLinha: string | null = null
let puloTitulo: string | null = null

export function marcarLinhaPorSeta(id: string): void {
  focoNaLinha = id
  puloTitulo = id
}

export function limparLinhaPorSeta(): void {
  focoNaLinha = null
  puloTitulo = null
}

/** A linha nova da lista deve receber o foco (uma vez). */
export function consumirFocoNaLinhaPorSeta(id: string): boolean {
  const era = focoNaLinha === id
  if (era) focoNaLinha = null
  return era
}

/** O título do detalhe não rouba o foco da linha trocada pela seta (uma vez). */
export function consumirLinhaPorSeta(id: string): boolean {
  const era = puloTitulo === id
  if (era) puloTitulo = null
  return era
}
