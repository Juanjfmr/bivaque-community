import { FalhaDaApi, ler } from "../api/cliente"

/**
 * Saúde e escolas da lista oficial da cidade. O lugar não confirmou nada, nem o
 * telefone: a fonte vem em cada um e a tela sempre a mostra.
 */
export type AreaDoLugar = "health" | "school"

export type LugarDaLista = Readonly<{
  id: string
  area: AreaDoLugar
  nome: string
  tipo: string
  /** especialidades ou etapas de ensino */
  faz: readonly string[]
  bairro: string | null
  sus: boolean
  fonte: string
}>

export type LugarDaFicha = LugarDaLista &
  Readonly<{ endereco: string | null; telefone: string | null; publica: boolean; data: string }>

export type OpcaoComConta = readonly [nome: string, quantos: number]

export type FiltrosDeLugares = Readonly<{
  q: string
  area: "" | "saude" | "escolas"
  faz: string
  bairro: string
  publica: boolean
}>

export type PaginaDeLugares = Readonly<{
  total: number
  /** o bairro da própria pessoa, que vem primeiro na lista */
  bairro: string | null
  soEscolas: boolean
  lugares: LugarDaLista[]
  especialidades: OpcaoComConta[]
  bairros: OpcaoComConta[]
  proximo: number | null
}>

type Linha = Record<string, unknown>

function invalido(): never {
  throw new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}

const texto = (l: Linha, chave: string): string => {
  const valor = l[chave]
  return typeof valor === "string" ? valor : invalido()
}

const textoOuNulo = (l: Linha, chave: string): string | null => {
  const valor = l[chave]
  return typeof valor === "string" && valor !== "" ? valor : null
}

const numero = (l: Linha, chave: string): number => {
  const valor = l[chave]
  return typeof valor === "number" ? valor : invalido()
}

const lista = (l: Linha, chave: string): unknown[] => {
  const valor = l[chave]
  return Array.isArray(valor) ? valor : invalido()
}

export function lugarDaLista(bruto: unknown): LugarDaLista {
  if (bruto === null || typeof bruto !== "object") return invalido()
  const l = bruto as Linha
  const area = l["kind"]
  if (area !== "health" && area !== "school") return invalido()
  const faz = l["specialties"]
  return {
    id: texto(l, "id"),
    area,
    nome: texto(l, "name"),
    tipo: texto(l, "service_type"),
    faz: Array.isArray(faz) ? faz.filter((item) => typeof item === "string") : [],
    bairro: textoOuNulo(l, "neighborhood"),
    sus: l["takes_sus"] === true,
    fonte: texto(l, "source"),
  }
}

const opcao = (bruto: unknown): OpcaoComConta => {
  const [nome, quantos] = Array.isArray(bruto) ? (bruto as unknown[]) : []
  return typeof nome === "string" && typeof quantos === "number" ? [nome, quantos] : invalido()
}

/** Os filtros como vão ao endereço da tela e à API: só o que está ligado. */
export function parametrosDosLugares(filtros: FiltrosDeLugares): URLSearchParams {
  const parametros = new URLSearchParams()
  for (const chave of ["area", "q", "faz", "bairro"] as const) {
    const valor = filtros[chave].trim()
    if (valor !== "") parametros.set(chave, valor)
  }
  if (filtros.publica) parametros.set("publica", "1")
  return parametros
}

export async function lerLugares(
  filtros: FiltrosDeLugares,
  opcoes: { signal?: AbortSignal; pagina?: number } = {},
): Promise<PaginaDeLugares> {
  const parametros = parametrosDosLugares(filtros)
  if ((opcoes.pagina ?? 1) > 1) parametros.set("pagina", String(opcoes.pagina))
  const corpo = await ler(`/api/app/lugares?${parametros}`, opcoes)
  return {
    total: numero(corpo, "total"),
    bairro: textoOuNulo(corpo, "bairro"),
    soEscolas: corpo["so_escolas"] === true,
    lugares: lista(corpo, "locais").map(lugarDaLista),
    especialidades: lista(corpo, "especialidades").map(opcao),
    bairros: lista(corpo, "bairros").map(opcao),
    proximo: corpo["proximo"] === null ? null : numero(corpo, "proximo"),
  }
}

export async function lerLugar(
  id: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<Readonly<{ cidade: string; lugar: LugarDaFicha }>> {
  const corpo = await ler(`/api/app/lugares/${encodeURIComponent(id)}`, opcoes)
  const l = corpo["lugar"] as Linha
  return {
    cidade: texto(corpo, "cidade"),
    lugar: {
      ...lugarDaLista(l),
      endereco: textoOuNulo(l, "address"),
      telefone: textoOuNulo(l, "phone"),
      publica: l["is_public"] === true,
      data: texto(l, "source_date"),
    },
  }
}
