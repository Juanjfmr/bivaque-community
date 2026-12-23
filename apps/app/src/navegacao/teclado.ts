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

/** Onde está o foco ou o último toque: na coluna da lista, no detalhe ou fora dos dois. */
export type ZonaDaTecla = "lista" | "detalhe" | "fora"

export function regiaoDoElemento(alvo: Element | null): ZonaDaTecla {
  if (alvo === null) return "fora"
  if (alvo.closest("[data-detalhe]") !== null) return "detalhe"
  if (alvo.closest("[data-lista]") !== null) return "lista"
  return "fora"
}

/**
 * A seta só troca o item com o foco na lista (ou logo após abrir pela lista).
 * Com o foco no corpo e o último toque no detalhe, a seta é do detalhe.
 */
export function zonaDaTecla(
  alvo: Element | null,
  corpo: boolean,
  ultimaRegiao: ZonaDaTecla | null,
): ZonaDaTecla {
  if (!corpo) return regiaoDoElemento(alvo)
  return ultimaRegiao ?? "fora"
}

/** O quanto a tecla de rolagem mexe o detalhe; `null` quando a tecla não é de rolagem. */
export function rolagemDaTeclaDoDetalhe(
  tecla: string,
  caixa: Readonly<{ scrollTop: number; clientHeight: number; scrollHeight: number }>,
): number | null {
  const maximo = Math.max(0, caixa.scrollHeight - caixa.clientHeight)
  const passo = 48
  const pagina = Math.max(passo, Math.round(caixa.clientHeight * 0.9))
  switch (tecla) {
    case "ArrowDown":
      return Math.min(maximo, caixa.scrollTop + passo)
    case "ArrowUp":
      return Math.max(0, caixa.scrollTop - passo)
    case "PageDown":
      return Math.min(maximo, caixa.scrollTop + pagina)
    case "PageUp":
      return Math.max(0, caixa.scrollTop - pagina)
    case "Home":
      return 0
    case "End":
      return maximo
    default:
      return null
  }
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
