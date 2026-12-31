/**
 * Filtros da aba Negócios no endereço: busca (`q`), categoria do servidor
 * (`categoria`), grupo do Explorar (`grupo`), salvos (`salvo=1`), tipo de serviço
 * (`tipo`), atendimento (`atende`), bairros (`bairro`), distância (`km`), vila (`vila=1`, só para quem
 * mora nela) e ordem (`ordem`). Lógica pura, sem roteador: é aqui que a leitura e a escrita da URL são provadas por teste.
 *
 * Todo filtro é recorte sobre a lista da cidade inteira, que o diretório pede em
 * lote, com o favorito de cada item: trocar um filtro não espera a rede.
 */
import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { lerGrupoDaUrl } from "@/lib/navegacao/grupos"
import {
  categoriaConhecida,
  EXPLORAR,
  type GrupoDeCategoria,
  negocioDoGrupo,
} from "@/src/inicio/categorias"
import { corresponde, segmento } from "./busca"
import {
  DISTANCIAS_KM,
  ehAtendimento,
  ehOrdemDosNegocios,
  ehQuando,
  type OrdemDosNegocios,
  temAtendimento,
} from "./opcoes"

export type FiltrosDeNegocios = Readonly<{
  q: string
  categoria: string | null
  grupo: string | null
  salvo: boolean
  tipos: readonly string[]
  atendimento: readonly string[]
  bairros: readonly string[]
  /** Até quantos quilômetros do bairro de quem lê; `null` é qualquer distância. */
  km: number | null
  /** Os negócios da vila; a tela só aplica para quem recebe a marca do servidor. */
  vila: boolean
  ordem: OrdemDosNegocios
}>

export const FILTROS_DE_NEGOCIOS_VAZIOS: FiltrosDeNegocios = {
  q: "",
  categoria: null,
  grupo: null,
  salvo: false,
  tipos: [],
  atendimento: [],
  bairros: [],
  km: null,
  vila: false,
  ordem: "completos",
}

/** Várias escolhas em um parâmetro só; bairro e tipo nunca têm a barra. */
const SEPARADOR = "|"
const LIMITE_DE_ESCOLHAS = 20

function listaDe(busca: string | Readonly<Record<string, unknown>>, chave: string): string[] {
  const bruto = valorDe(busca, chave)
  if (typeof bruto !== "string") return []
  const itens = bruto.split(SEPARADOR).map((item) => item.trim())
  return [...new Set(itens)]
    .filter((item) => item !== "" && item.length <= 80)
    .slice(0, LIMITE_DE_ESCOLHAS)
}

/** As escolhas novas, para a URL e para o objeto do roteador. */
function escolhasNaBusca(filtros: FiltrosDeNegocios): Record<string, string> {
  return {
    ...(filtros.tipos.length > 0 ? { tipo: filtros.tipos.join(SEPARADOR) } : {}),
    ...(filtros.atendimento.length > 0 ? { atende: filtros.atendimento.join(SEPARADOR) } : {}),
    ...(filtros.bairros.length > 0 ? { bairro: filtros.bairros.join(SEPARADOR) } : {}),
    ...(filtros.km === null ? {} : { km: String(filtros.km) }),
    ...(filtros.vila ? { vila: "1" } : {}),
    ...(filtros.ordem === "completos" ? {} : { ordem: filtros.ordem }),
  }
}

function valorDe(busca: string | Readonly<Record<string, unknown>>, chave: string): unknown {
  if (typeof busca === "string") return new URLSearchParams(busca).get(chave)
  return busca[chave]
}

function ligado(busca: string | Readonly<Record<string, unknown>>, chave: string): boolean {
  const valor = valorDe(busca, chave)
  return valor === "1" || valor === 1 || valor === true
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
  const ordem = valorDe(busca, "ordem")
  return {
    q,
    categoria,
    grupo: grupo?.id ?? null,
    salvo: ligado(busca, "salvo"),
    tipos: listaDe(busca, "tipo"),
    atendimento: listaDe(busca, "atende").filter(ehAtendimento),
    bairros: listaDe(busca, "bairro"),
    km: DISTANCIAS_KM.find((km) => String(km) === String(valorDe(busca, "km"))) ?? null,
    vila: ligado(busca, "vila"),
    ordem: ehOrdemDosNegocios(ordem) ? ordem : "completos",
  }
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
  return { ...parametros, ...escolhasNaBusca(filtros) }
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
): Readonly<Record<string, string | boolean | number>> {
  const busca: Record<string, string | boolean | number> = {}
  const q = filtros.q.trim()
  if (q !== "") busca["q"] = q
  if (filtros.categoria !== null && categoriaConhecida(filtros.categoria))
    busca["categoria"] = filtros.categoria
  if (filtros.grupo !== null && grupoDe(filtros.grupo) !== null) busca["grupo"] = filtros.grupo
  if (filtros.salvo) busca["salvo"] = true
  /* número de verdade: como texto o roteador o escreveria entre aspas no endereço */
  return {
    ...busca,
    ...escolhasNaBusca(filtros),
    ...(filtros.km === null ? {} : { km: filtros.km }),
  }
}

export function urlComFiltros(caminho: string, filtros: FiltrosDeNegocios): string {
  return `${caminho}${buscaComFiltros(filtros)}`
}

/** Recorte: grupo, categoria, salvos, busca, tipo, atendimento (todos) e bairro (qualquer); a ordem da lista é mantida. */
export function filtrarNegocios(
  negocios: readonly ResumoDoNegocio[],
  filtros: FiltrosDeNegocios,
): readonly ResumoDoNegocio[] {
  return negocios.filter((negocio) => {
    if (filtros.grupo !== null && !negocioDoGrupo(filtros.grupo, negocio.categoria)) return false
    if (filtros.categoria !== null && negocio.categoria !== filtros.categoria) return false
    if (filtros.salvo && negocio.salvo !== true) return false
    if (filtros.vila && negocio.vila === undefined) return false
    if (filtros.q !== "" && !corresponde(negocio, filtros.q)) return false
    if (filtros.tipos.length > 0 && !filtros.tipos.includes(segmento(negocio))) return false
    if (!filtros.atendimento.every((codigo) => temAtendimento(negocio, codigo))) return false
    if (filtros.km !== null && (negocio.distanciaKm ?? Number.MAX_VALUE) > filtros.km) return false
    if (
      filtros.bairros.length > 0 &&
      !filtros.bairros.some((bairro) => negocio.bairros?.includes(bairro))
    )
      return false
    return true
  })
}

/**
 * Sem nenhuma marca da vila na resposta, `?vila=1` não existe: a lista é a de sempre, sem
 * vazio nem chip que conte a quem é de fora que há negócios da vila.
 */
export function semVilaDeFora(
  filtros: FiltrosDeNegocios,
  negocios: readonly ResumoDoNegocio[],
): FiltrosDeNegocios {
  return filtros.vila && !negocios.some((negocio) => negocio.vila !== undefined)
    ? { ...filtros, vila: false }
    : filtros
}

/** Há algum filtro ativo que justifique o botão de limpar. */
export function temFiltroAtivo(filtros: FiltrosDeNegocios): boolean {
  return (
    filtros.q.trim() !== "" ||
    filtros.categoria !== null ||
    filtros.grupo !== null ||
    filtros.salvo ||
    filtros.vila ||
    escolhidos(filtros) > 0
  )
}

/** Quantas escolhas o chip Filtros conta: tipo, atendimento, bairro e distância. */
export function escolhidos(filtros: FiltrosDeNegocios): number {
  return (
    filtros.tipos.length +
    filtros.atendimento.length +
    filtros.bairros.length +
    (filtros.km === null ? 0 : 1)
  )
}

/** Trocar de categoria tira o que só existia na anterior; "Com fotos" e o Quando valem em todas. */
export function comCategoria(
  filtros: FiltrosDeNegocios,
  categoria: string | null,
): FiltrosDeNegocios {
  return {
    ...filtros,
    categoria,
    grupo: null,
    tipos: [],
    atendimento: filtros.atendimento.filter((codigo) => codigo === "foto" || ehQuando(codigo)),
  }
}
