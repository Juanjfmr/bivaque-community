import { type FiltrosDoGuia, filtrosDaUrl, LIMITE_DO_TERMO } from "./filtros-da-url"

export { type FiltrosDoGuia, LIMITE_DO_TERMO }

export const FILTROS_DO_GUIA_VAZIOS: FiltrosDoGuia = { termo: "", categoria: null }

type LocalizacaoDaUrl = {
  search?: Readonly<Record<string, unknown>> | undefined
  searchStr?: string | undefined
}

/**
 * O recorte do Guia lido do que o roteador já interpretou. Sem `search` cheio,
 * cai no `searchStr` cru; o tema da lista nunca inventa filtro que o endereço
 * não tem.
 */
export function lerFiltrosDaLocalizacao(localizacao: LocalizacaoDaUrl): FiltrosDoGuia {
  const busca = localizacao.search
  if (
    busca !== undefined &&
    (Object.keys(busca).length > 0 ||
      localizacao.searchStr === undefined ||
      localizacao.searchStr === "")
  ) {
    return filtrosDaUrl(busca)
  }
  return filtrosDaUrl(Object.fromEntries(new URLSearchParams(localizacao.searchStr ?? "")))
}

/** Só o que está ativo entra no `search` do roteador; texto além do teto não vira pedido inválido. */
export function buscaDoRoteador(filtros: FiltrosDoGuia): Readonly<Record<string, string>> {
  const busca: Record<string, string> = {}
  const termo = filtros.termo.trim()
  if (termo !== "" && termo.length <= LIMITE_DO_TERMO) busca["q"] = termo
  if (filtros.categoria !== null) busca["categoria"] = filtros.categoria
  return busca
}

export function temFiltroAtivo(filtros: FiltrosDoGuia): boolean {
  return filtros.termo.trim() !== "" || filtros.categoria !== null
}

/** O endereço da lista com o recorte atual; sem filtro, `/guia`. */
export function urlDoGuia(filtros: FiltrosDoGuia, caminho = "/guia"): string {
  const busca = new URLSearchParams(buscaDoRoteador(filtros)).toString()
  return busca === "" ? caminho : `${caminho}?${busca}`
}
