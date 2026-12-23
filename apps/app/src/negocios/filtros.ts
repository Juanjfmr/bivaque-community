/**
 * Filtros da aba Negócios no endereço: busca (`q`), categoria do servidor
 * (`categoria`), grupo do Explorar (`grupo`), salvos (`salvo=1`). Lógica pura,
 * sem roteador: é aqui que a leitura e a escrita da URL são provadas por teste.
 *
 * O servidor só filtra por categoria; busca e salvos são recortes sobre a lista
 * carregada (o diretório pede em lote, com o favorito de cada item).
 */
import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { lerGrupoDaUrl } from "@/lib/navegacao/grupos"
import {
  categoriaConhecida,
  EXPLORAR,
  type GrupoDeCategoria,
  negocioDoGrupo,
} from "@/src/inicio/categorias"
import { corresponde } from "./busca"

export type FiltrosDeNegocios = Readonly<{
  q: string
  categoria: string | null
  grupo: string | null
  salvo: boolean
}>

export const FILTROS_DE_NEGOCIOS_VAZIOS: FiltrosDeNegocios = {
  q: "",
  categoria: null,
  grupo: null,
  salvo: false,
}

function valorDe(busca: string | Readonly<Record<string, unknown>>, chave: string): unknown {
  if (typeof busca === "string") return new URLSearchParams(busca).get(chave)
  return busca[chave]
}

/** O grupo do catálogo Explorar que veio em `?grupo=`, quando conhecido. */
export function grupoDe(grupoId: string | null): GrupoDeCategoria | null {
  return grupoId === null ? null : (EXPLORAR.find((item) => item.id === grupoId) ?? null)
}

export function lerFiltrosDeNegocios(
  busca: string | Readonly<Record<string, unknown>>,
): FiltrosDeNegocios {
  const bruto = valorDe(busca, "q")
  const q = typeof bruto === "string" ? bruto.trim() : ""
  const categoriaBruta = valorDe(busca, "categoria")
  const categoria =
    typeof categoriaBruta === "string" && categoriaConhecida(categoriaBruta) ? categoriaBruta : null
  const grupo = lerGrupoDaUrl(busca)
  const salvoBruto = valorDe(busca, "salvo")
  const salvo = salvoBruto === "1" || salvoBruto === 1 || salvoBruto === true
  return { q, categoria, grupo: grupo?.id ?? null, salvo }
}

/**
 * Lê os filtros do que o roteador já interpretou (`location.search`), caindo
 * no texto cru só quando o search objeto não veio preenchido.
 */
export function lerFiltrosDaLocalizacao(localizacao: {
  search?: Readonly<Record<string, unknown>> | undefined
  searchStr?: string | undefined
}): FiltrosDeNegocios {
  const busca = localizacao.search
  if (
    busca !== undefined &&
    (Object.keys(busca).length > 0 ||
      localizacao.searchStr === undefined ||
      localizacao.searchStr === "")
  ) {
    return lerFiltrosDeNegocios(busca)
  }
  return lerFiltrosDeNegocios(localizacao.searchStr ?? "")
}

/** Só as chaves ativas viram parâmetro; filtro no padrão some do endereço. */
export function parametrosDosFiltros(filtros: FiltrosDeNegocios): Record<string, string> {
  const parametros: Record<string, string> = {}
  const q = filtros.q.trim()
  if (q !== "") parametros["q"] = q
  if (filtros.categoria !== null && categoriaConhecida(filtros.categoria))
    parametros["categoria"] = filtros.categoria
  if (filtros.grupo !== null && grupoDe(filtros.grupo) !== null) parametros["grupo"] = filtros.grupo
  if (filtros.salvo) parametros["salvo"] = "1"
  return parametros
}

export function buscaComFiltros(filtros: FiltrosDeNegocios): string {
  const busca = new URLSearchParams(parametrosDosFiltros(filtros)).toString()
  return busca === "" ? "" : `?${busca}`
}

/**
 * Filtros no objeto `search` do roteador: `q` vai como string e volta string,
 * mesmo quando parece número (`1e2` não vira `100`). O restante são valores
 * nativos que o próprio roteador lê de volta.
 */
export function buscaDoRoteador(
  filtros: FiltrosDeNegocios,
): Readonly<Record<string, string | boolean>> {
  const busca: Record<string, string | boolean> = {}
  const q = filtros.q.trim()
  if (q !== "") busca["q"] = q
  if (filtros.categoria !== null && categoriaConhecida(filtros.categoria))
    busca["categoria"] = filtros.categoria
  if (filtros.grupo !== null && grupoDe(filtros.grupo) !== null) busca["grupo"] = filtros.grupo
  if (filtros.salvo) busca["salvo"] = true
  return busca
}

export function urlComFiltros(caminho: string, filtros: FiltrosDeNegocios): string {
  return `${caminho}${buscaComFiltros(filtros)}`
}

/**
 * A categoria que a consulta manda ao servidor. Grupo com um código vira a
 * categoria dele; grupo com dois códigos (ou nenhum) consulta sem categoria e
 * o recorte do grupo é feito na lista carregada, porque o servidor aceita uma
 * categoria por pedido.
 */
export function categoriaDaConsulta(filtros: FiltrosDeNegocios): string | null {
  if (filtros.categoria !== null) return filtros.categoria
  const grupo = grupoDe(filtros.grupo)
  return grupo !== null && grupo.codigos.length === 1 ? (grupo.codigos[0] ?? null) : null
}

/**
 * Grupo com dois códigos não cabe numa categoria só do servidor: a busca,
 * salvos e esse grupo são recortados sobre as páginas carregadas. Nesses
 * casos a lista percorre as páginas seguintes sozinha até o cursor acabar.
 */
export function recorteLocal(filtros: FiltrosDeNegocios): boolean {
  if (filtros.q.trim() !== "" || filtros.salvo) return true
  const grupo = grupoDe(filtros.grupo)
  return grupo !== null && grupo.codigos.length !== 1
}

/** Recorte local: grupo, categoria, salvos e busca; a ordem da lista é mantida. */
export function filtrarNegocios(
  negocios: readonly ResumoDoNegocio[],
  filtros: FiltrosDeNegocios,
): readonly ResumoDoNegocio[] {
  return negocios.filter((negocio) => {
    if (filtros.grupo !== null && !negocioDoGrupo(filtros.grupo, negocio.categoria)) return false
    if (filtros.categoria !== null && negocio.categoria !== filtros.categoria) return false
    if (filtros.salvo && negocio.salvo !== true) return false
    if (filtros.q !== "" && !corresponde(negocio, filtros.q)) return false
    return true
  })
}

/** Há algum filtro ativo que justifique o botão de limpar. */
export function temFiltroAtivo(filtros: FiltrosDeNegocios): boolean {
  return (
    filtros.q.trim() !== "" || filtros.categoria !== null || filtros.grupo !== null || filtros.salvo
  )
}
