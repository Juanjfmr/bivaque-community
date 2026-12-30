import { type FiltroDePerguntas, TOPICOS_DAS_PERGUNTAS } from "@/lib/dados/perguntas"
import { LIMITE_DO_TERMO } from "@/src/busca/termo-url"

/**
 * Filtros da Comunidade na URL (`aba`, `filtro`, `topico` e `q`). O roteador é o dono do
 * endereço: a tela lê daqui e escreve de volta, então recarregar ou voltar de
 * uma pergunta mantém a mesma lista.
 */

export type AbaDaComunidade = "perguntas" | "desapegos"

export type FiltrosDaComunidade = Readonly<{
  aba: AbaDaComunidade
  filtro: FiltroDePerguntas
  /** id do assunto da lista fechada; vazio é "todos" */
  topico: string
  q: string
}>

export const FILTROS_DA_COMUNIDADE_PADRAO: FiltrosDaComunidade = {
  aba: "perguntas",
  filtro: "todas",
  topico: "",
  q: "",
}

const FILTROS: readonly FiltroDePerguntas[] = ["todas", "ajuda", "resolvidas", "minhas"]

/** Onde o Voltar de uma pergunta pode cair: a Comunidade, o formulário ou a Minha Mudança. */
const RAIZES_DE_VOLTA = ["/comunidade", "/perguntar", "/mudanca", "/guia", "/lugares"] as const

function ehFiltro(valor: unknown): valor is FiltroDePerguntas {
  return typeof valor === "string" && (FILTROS as readonly string[]).includes(valor)
}

function semAspasDeJson(valor: string): string {
  if (valor.length < 2 || !valor.startsWith('"') || !valor.endsWith('"')) return valor
  try {
    const lido: unknown = JSON.parse(valor)
    return typeof lido === "string" ? lido : valor
  } catch {
    return valor
  }
}

function valor(busca: string | Readonly<Record<string, unknown>>, chave: string): unknown {
  if (typeof busca === "string") {
    const texto = busca.startsWith("?") ? busca.slice(1) : busca
    const bruto = new URLSearchParams(texto).get(chave)
    return bruto === null ? null : semAspasDeJson(bruto)
  }
  return busca[chave]
}

/**
 * Lê a URL. `aba=desapegos` só vale quando a outra entrega já ofereceu a tela;
 * enquanto não há Desapegos, um link para lá abre Perguntas em vez de uma aba vazia.
 */
export function lerFiltrosDaComunidade(
  busca: string | Readonly<Record<string, unknown>> = "",
  desapegosDisponiveis = false,
): FiltrosDaComunidade {
  const aba: AbaDaComunidade =
    valor(busca, "aba") === "desapegos" && desapegosDisponiveis ? "desapegos" : "perguntas"
  const brutoFiltro = valor(busca, "filtro")
  const filtro = ehFiltro(brutoFiltro) ? brutoFiltro : "todas"
  const brutoTopico = valor(busca, "topico")
  const topico = TOPICOS_DAS_PERGUNTAS.find((item) => item.id === brutoTopico)?.id ?? ""
  const brutoQ = valor(busca, "q")
  const q = typeof brutoQ === "string" ? brutoQ.trim().slice(0, LIMITE_DO_TERMO) : ""
  return { aba, filtro, topico, q }
}

/**
 * Os filtros da lista quando a tela está aberta dentro de outra rota (a lista
 * lateral da pergunta): a origem guardada no histórico é a fonte, com o mesmo
 * endereço que o Voltar restaura.
 */
export function lerFiltrosDaOrigem(origem: unknown): FiltrosDaComunidade {
  const destino = destinoDeVoltaDaPergunta(origem)
  if (!destino.startsWith("/comunidade")) return FILTROS_DA_COMUNIDADE_PADRAO
  const consulta = destino.indexOf("?")
  return lerFiltrosDaComunidade(consulta === -1 ? "" : destino.slice(consulta))
}

/** O endereço da lista; o que está no padrão não aparece na URL. */
export function urlDaComunidade(filtros: FiltrosDaComunidade): string {
  const parametros = new URLSearchParams()
  if (filtros.aba !== FILTROS_DA_COMUNIDADE_PADRAO.aba) parametros.set("aba", filtros.aba)
  if (filtros.filtro !== FILTROS_DA_COMUNIDADE_PADRAO.filtro)
    parametros.set("filtro", filtros.filtro)
  if (filtros.topico !== "") parametros.set("topico", filtros.topico)
  if (filtros.q !== "") parametros.set("q", filtros.q)
  const busca = parametros.toString()
  return busca === "" ? "/comunidade" : `/comunidade?${busca}`
}

/**
 * Os filtros no objeto `search` do roteador: `q` vai como string e volta
 * string, mesmo quando parece número (`?q=1e2` não vira `100`).
 */
export function buscaDaComunidade(filtros: FiltrosDaComunidade): Readonly<Record<string, string>> {
  const busca: Record<string, string> = {}
  if (filtros.aba !== FILTROS_DA_COMUNIDADE_PADRAO.aba) busca["aba"] = filtros.aba
  if (filtros.filtro !== FILTROS_DA_COMUNIDADE_PADRAO.filtro) busca["filtro"] = filtros.filtro
  if (filtros.topico !== "") busca["topico"] = filtros.topico
  if (filtros.q !== "") busca["q"] = filtros.q
  return busca
}

/** Se o endereço guardado no histórico é uma origem interna conhecida. */
export function origemInterna(origem: unknown): origem is string {
  return (
    typeof origem === "string" &&
    origem.startsWith("/") &&
    !origem.startsWith("//") &&
    destinoDeVoltaDaPergunta(origem) === origem
  )
}

/**
 * Destino do Voltar de uma pergunta: a origem guardada quando ela é a lista ou o
 * formulário do próprio app; qualquer outro valor cai na lista padrão.
 */
export function destinoDeVoltaDaPergunta(origem: unknown): string {
  if (typeof origem !== "string") return "/comunidade"
  if (/^\/lugar\/[0-9a-f-]{36}$/.test(origem)) return origem
  for (const raiz of RAIZES_DE_VOLTA) {
    if (origem === raiz) return origem
    if (!origem.startsWith(raiz)) continue
    const resto = origem.slice(raiz.length)
    if (resto.startsWith("?") || resto.startsWith("#")) return origem
  }
  return "/comunidade"
}
