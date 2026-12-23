import { type FiltrosDeNegocios, recorteLocal } from "./filtros"

/**
 * Com busca, salvos ou grupo de dois códigos, o recorte só termina depois de
 * percorrer as páginas seguintes: a lista busca uma de cada vez até o cursor
 * acabar, mostrando "Procurando em mais negócios" em vez de um vazio cedo.
 */
export function devePercorrerPaginas(filtros: FiltrosDeNegocios): boolean {
  return recorteLocal(filtros)
}

export function deveBuscarProximaPagina(opcoes: {
  filtros: FiltrosDeNegocios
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
    devePercorrerPaginas(opcoes.filtros) &&
    opcoes.temMais &&
    !opcoes.buscandoProxima &&
    !opcoes.buscando &&
    !opcoes.erroProxima &&
    !opcoes.pausada &&
    !opcoes.semPermissao
  )
}

/**
 * A lista ainda vai receber mais páginas sozinha (percurso do recorte local).
 * Enquanto isso, uma linha acionada que ainda não apareceu pode chegar; quando
 * isso não é mais verdade, o foco pendente é descartado.
 */
export function aindaVaiCarregarLista(opcoes: {
  filtros: FiltrosDeNegocios
  temMais: boolean
  buscando: boolean
  erroProxima: boolean
  pausada: boolean
}): boolean {
  if (opcoes.buscando) return true
  if (opcoes.erroProxima || opcoes.pausada) return false
  return devePercorrerPaginas(opcoes.filtros) && opcoes.temMais
}
