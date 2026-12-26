import type { FiltrosDoMercado } from "@/lib/dados/mercado"
import {
  type CategoriaDeDesapego,
  CONDICOES_DOS_DESAPEGOS,
  type CondicaoDeDesapego,
  ehCategoriaDeDesapego,
  ehCondicaoDeDesapego,
  ehOrdemDosDesapegos,
  type OrdemDosDesapegos,
} from "./catalogo"

/**
 * Filtros da aba Desapegos na URL da Comunidade: `aba=desapegos` mais os
 * critérios que o servidor filtra (busca, categoria, condição, só doação,
 * bairro, faixa em centavos e ordem). Lógica pura, sem roteador: é aqui que a
 * leitura e a escrita do endereço são provadas por teste.
 */

export type FiltrosDosDesapegos = Readonly<{
  q: string
  categoria: CategoriaDeDesapego | null
  condicoes: readonly CondicaoDeDesapego[]
  somenteDoacao: boolean
  bairro: string
  /** Faixa em centavos, como o servidor recebe; zero é um valor válido. */
  precoMinCents: number | null
  precoMaxCents: number | null
  ordem: OrdemDosDesapegos
}>

export const FILTROS_DOS_DESAPEGOS_VAZIOS: FiltrosDosDesapegos = {
  q: "",
  categoria: null,
  condicoes: [],
  somenteDoacao: false,
  bairro: "",
  precoMinCents: null,
  precoMaxCents: null,
  ordem: "recent",
}

const LIMITE_DO_TERMO = 120
const LIMITE_DO_BAIRRO = 80
const CONDICOES_ORDENADAS: readonly CondicaoDeDesapego[] = CONDICOES_DOS_DESAPEGOS.map(
  (condicao) => condicao.valor,
)

function semAspasDeJson(valor: string): string {
  if (valor.length < 2 || !valor.startsWith('"') || !valor.endsWith('"')) return valor
  try {
    const lido: unknown = JSON.parse(valor)
    return typeof lido === "string" ? lido : valor
  } catch {
    return valor
  }
}

function valoresDe(
  busca: string | Readonly<Record<string, unknown>>,
  chave: string,
): readonly unknown[] {
  if (typeof busca === "string") {
    const texto = busca.startsWith("?") ? busca.slice(1) : busca
    return new URLSearchParams(texto).getAll(chave).map((valor) => semAspasDeJson(valor))
  }
  const valor = busca[chave]
  return Array.isArray(valor) ? valor : valor === undefined ? [] : [valor]
}

function primeiroTexto(valores: readonly unknown[]): string | null {
  for (const valor of valores) {
    if (typeof valor === "string") return valor
    if (typeof valor === "number" && Number.isFinite(valor)) return String(valor)
  }
  return null
}

/** Inteiro não negativo: zero fica zero, valor torto vira null. */
function inteiroNaoNegativo(valor: unknown): number | null {
  if (typeof valor === "number") {
    return Number.isSafeInteger(valor) && valor >= 0 ? valor : null
  }
  if (typeof valor !== "string" || !/^\d+$/.test(valor.trim())) return null
  const numero = Number.parseInt(valor.trim(), 10)
  return Number.isSafeInteger(numero) ? numero : null
}

function ligado(valor: unknown): boolean {
  return valor === "1" || valor === 1 || valor === true
}

export function lerFiltrosDosDesapegos(
  busca: string | Readonly<Record<string, unknown>>,
): FiltrosDosDesapegos {
  const q = (primeiroTexto(valoresDe(busca, "q")) ?? "").trim().slice(0, LIMITE_DO_TERMO)
  const categoriaBruta = primeiroTexto(valoresDe(busca, "categoria"))
  const categoria = ehCategoriaDeDesapego(categoriaBruta) ? categoriaBruta : null

  const marcadas = new Set<CondicaoDeDesapego>()
  for (const valor of valoresDe(busca, "condicao")) {
    if (ehCondicaoDeDesapego(valor)) marcadas.add(valor)
    else if (typeof valor === "string") {
      for (const parte of valor.split(",")) {
        const limpo = parte.trim()
        if (ehCondicaoDeDesapego(limpo)) marcadas.add(limpo)
      }
    }
  }
  const condicoes = CONDICOES_ORDENADAS.filter((condicao) => marcadas.has(condicao))

  const somenteDoacao = valoresDe(busca, "doacao").some(ligado)
  const bairro = (primeiroTexto(valoresDe(busca, "bairro")) ?? "").trim().slice(0, LIMITE_DO_BAIRRO)
  const precoMinCents = inteiroNaoNegativo(primeiroTexto(valoresDe(busca, "preco_min"))) ?? null
  const precoMaxCents = inteiroNaoNegativo(primeiroTexto(valoresDe(busca, "preco_max"))) ?? null
  const ordemBruta = primeiroTexto(valoresDe(busca, "ordem"))
  const ordem = ehOrdemDosDesapegos(ordemBruta) ? ordemBruta : "recent"

  return {
    q,
    categoria,
    condicoes,
    somenteDoacao,
    bairro,
    precoMinCents,
    precoMaxCents,
    ordem,
  }
}

/** O endereço da aba Desapegos com os filtros ativos; `aba` sempre presente. */
export function urlDosDesapegos(filtros: FiltrosDosDesapegos): string {
  const parametros = new URLSearchParams()
  parametros.set("aba", "desapegos")
  const q = filtros.q.trim()
  if (q !== "") parametros.set("q", q)
  if (ehCategoriaDeDesapego(filtros.categoria)) parametros.set("categoria", filtros.categoria)
  for (const condicao of filtros.condicoes) {
    if (ehCondicaoDeDesapego(condicao)) parametros.append("condicao", condicao)
  }
  if (filtros.somenteDoacao) parametros.set("doacao", "1")
  const bairro = filtros.bairro.trim()
  if (bairro !== "") parametros.set("bairro", bairro)
  if (filtros.precoMinCents !== null) parametros.set("preco_min", String(filtros.precoMinCents))
  if (filtros.precoMaxCents !== null) parametros.set("preco_max", String(filtros.precoMaxCents))
  if (filtros.ordem !== "recent") parametros.set("ordem", filtros.ordem)
  return `/comunidade?${parametros.toString()}`
}

/** Lê os filtros guardados em `state.origem` pela lista lateral do detalhe. */
export function lerFiltrosDosDesapegosDaOrigem(origem: unknown): FiltrosDosDesapegos {
  if (typeof origem !== "string") return FILTROS_DOS_DESAPEGOS_VAZIOS
  let url: URL
  try {
    url = new URL(origem, "https://bivaque.invalid")
  } catch {
    return FILTROS_DOS_DESAPEGOS_VAZIOS
  }
  if (url.origin !== "https://bivaque.invalid" || url.pathname !== "/comunidade") {
    return FILTROS_DOS_DESAPEGOS_VAZIOS
  }
  return lerFiltrosDosDesapegos(url.search)
}

/**
 * Quantos critérios do painel estão ativos (busca e ordem não contam). A
 * faixa de preço conta uma vez, ainda que tenha mínimo e máximo.
 */
export function contarFiltrosAtivos(filtros: FiltrosDosDesapegos): number {
  const faixa = filtros.precoMinCents !== null || filtros.precoMaxCents !== null
  return (
    (filtros.categoria !== null ? 1 : 0) +
    (filtros.condicoes.length > 0 ? 1 : 0) +
    (filtros.somenteDoacao ? 1 : 0) +
    (filtros.bairro.trim() !== "" ? 1 : 0) +
    (faixa ? 1 : 0)
  )
}

/** Tira os critérios do painel, mantendo busca e ordem. */
export function limparFiltrosDosDesapegos(filtros: FiltrosDosDesapegos): FiltrosDosDesapegos {
  return {
    ...FILTROS_DOS_DESAPEGOS_VAZIOS,
    q: filtros.q,
    ordem: filtros.ordem,
  }
}

/** O que a consulta de `lerMercado` recebe para a aba de desapegos. */
export function filtrosParaConsulta(filtros: FiltrosDosDesapegos): FiltrosDoMercado {
  return {
    tipo: "item",
    ordem: filtros.ordem,
    ...(filtros.q.trim() !== "" ? { q: filtros.q.trim() } : {}),
    ...(filtros.bairro.trim() !== "" ? { bairro: filtros.bairro.trim() } : {}),
    ...(filtros.categoria !== null ? { categoria: filtros.categoria } : {}),
    ...(filtros.condicoes.length > 0 ? { condicoes: filtros.condicoes } : {}),
    ...(filtros.somenteDoacao ? { somenteDoacao: true } : {}),
    ...(filtros.precoMinCents !== null ? { precoMinCents: filtros.precoMinCents } : {}),
    ...(filtros.precoMaxCents !== null ? { precoMaxCents: filtros.precoMaxCents } : {}),
  }
}
