// Partes do catálogo de rotas usadas por jornadas e testes, não pela moldura:
// ficam fora do JS inicial e entram no chunk de quem as importa.
import { BASE_PUBLICA, ESTADOS_DA_ENTRADA, rotaPorNome } from "./rotas"

export const SUBABAS_DO_MERCADO = ["desapegos", "imoveis", "negocios"] as const

export type SubAbaDoMercado = (typeof SUBABAS_DO_MERCADO)[number]

/**
 * Endereços antigos do Mercado (NAV-002): cada um levava a uma tela própria e
 * hoje é a mesma tela, na aba correspondente. O catálogo os mantém para o
 * roteador reconhecer o endereço e redirecionar; link interno usa o Mercado.
 */
export const ENDERECOS_ANTIGOS_DO_MERCADO: Readonly<Record<string, SubAbaDoMercado>> = {
  catalogo: "desapegos",
  desapegos: "desapegos",
  imoveis: "imoveis",
}

/** A aba pedida na busca do Mercado; sem aba (ou fora da lista) é Desapegos. */
export function lerAbaDaUrl(busca: Readonly<Record<string, unknown>>): SubAbaDoMercado {
  const valor = busca["aba"]
  return typeof valor === "string" && (SUBABAS_DO_MERCADO as readonly string[]).includes(valor)
    ? (valor as SubAbaDoMercado)
    : "desapegos"
}

/** A rota canônica de um nome: endereço antigo do Mercado é o próprio Mercado. */
export function rotaCanonica(nome: string): string {
  return ENDERECOS_ANTIGOS_DO_MERCADO[nome] === undefined ? nome : "mercado"
}

/**
 * A busca do endereço canônico de um endereço antigo do Mercado: a aba que ele
 * representava mais os filtros que vieram na URL. `null` fora dos antigos.
 */
export function buscaDoEnderecoAntigo(
  nome: string,
  busca: Readonly<Record<string, unknown>>,
): Record<string, unknown> | null {
  const aba = ENDERECOS_ANTIGOS_DO_MERCADO[nome]
  return aba === undefined ? null : { ...busca, aba }
}

export function tituloDaRota(nome: string, cidade?: string): string {
  const rota = rotaPorNome(nome)
  if (!rota) throw new Error(`Rota desconhecida: ${nome}`)
  return rota.titulo.replace("{cidade}", cidade ?? "{cidade}")
}

/**
 * Monta o caminho do roteador (sem a base pública). Sem o parâmetro
 * obrigatório, devolve `null` quando a rota não tem forma sem parâmetro.
 */
export function caminhoComParametros(
  nome: string,
  parametros?: Readonly<Record<string, string>> | undefined,
): string | null {
  const rota = rotaPorNome(nome)
  if (!rota) return null
  if (rota.parametro === null) return rota.caminho
  const valor = parametros?.[rota.parametro]
  if (valor === undefined || valor === "") {
    return rota.caminhoSemParametro
  }
  return rota.caminho.replace(`$${rota.parametro}`, encodeURIComponent(valor))
}

export function urlPublica(
  nome: string,
  parametros?: Readonly<Record<string, string>> | undefined,
): string | null {
  const caminho = caminhoComParametros(nome, parametros)
  return caminho === null ? null : `${BASE_PUBLICA}${caminho}`
}

export type ValidacaoDeParametros = { ok: true } | { ok: false; motivo: string }

export function validarParametros(
  nome: string,
  parametros: Readonly<Record<string, string | undefined>>,
): ValidacaoDeParametros {
  const rota = rotaPorNome(nome)
  if (!rota) return { ok: false, motivo: `Rota desconhecida: ${nome}` }
  if (rota.parametro === null) return { ok: true }

  const valor = parametros[rota.parametro]
  if (valor === undefined) {
    // As rotas que existem nas duas formas (`entrar`, `ajuda`) valem sem o
    // parâmetro; as demais precisam dele para a tela existir.
    return rota.caminhoSemParametro === null
      ? { ok: false, motivo: `Falta o parâmetro ${rota.parametro}.` }
      : { ok: true }
  }
  if (valor.trim() === "") {
    return { ok: false, motivo: `Falta o parâmetro ${rota.parametro}.` }
  }
  if (rota.nome === "entrar" && !(ESTADOS_DA_ENTRADA as readonly string[]).includes(valor)) {
    return { ok: false, motivo: `Passo de entrada desconhecido: ${valor}` }
  }
  return { ok: true }
}
