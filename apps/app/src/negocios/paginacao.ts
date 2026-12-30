/**
 * A lista percorre as páginas sozinha, uma de cada vez, até o cursor acabar: a
 * ordem, a contagem e os filtros só valem sobre a cidade inteira.
 */
export function deveBuscarProximaPagina(opcoes: {
  temDados: boolean
  temMais: boolean
  buscandoProxima: boolean
  /** Qualquer leitura em voo (inclusive a primeira página ou um refetch). */
  buscando?: boolean
  erroProxima: boolean
  pausada: boolean
  semPermissao: boolean
}): boolean {
  return (
    opcoes.temDados &&
    opcoes.temMais &&
    !opcoes.buscandoProxima &&
    !opcoes.buscando &&
    !opcoes.erroProxima &&
    !opcoes.pausada &&
    !opcoes.semPermissao
  )
}

/**
 * A lista ainda vai receber mais páginas sozinha. Enquanto isso, uma linha
 * acionada que ainda não apareceu pode chegar; quando isso não é mais verdade,
 * o foco pendente é descartado.
 */
export function aindaVaiCarregarLista(opcoes: {
  temMais: boolean
  buscando: boolean
  erroProxima: boolean
  pausada: boolean
}): boolean {
  if (opcoes.buscando) return true
  if (opcoes.erroProxima || opcoes.pausada) return false
  return opcoes.temMais
}
