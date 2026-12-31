import type { ParteId } from "./partes"
import type { SemanaEmEdicao } from "./semana"

/**
 * F07 — rascunho de "Meu negócio", em memória e por conta.
 *
 * Uma parte por vez fica aberta; o que foi digitado (e a foto escolhida) mora
 * aqui até salvar ou até sair da tela. Nunca vai para armazenamento do
 * aparelho e nunca guarda telefone: o número fica só no estado da tela e o
 * rascunho do telefone registra apenas se ele ficou público.
 */
export type RascunhoDeFicha = Readonly<{
  tipo: "ficha"
  nome: string
  categoria: string
  descricao: string
}>

export type RascunhoDeServicos = Readonly<{
  tipo: "servicos"
  novoTitulo: string
  novaDescricao: string
  novoPreco: string
  precoEditando: Readonly<{ id: string; texto: string }> | null
}>

export type RascunhoDeFotos = Readonly<{
  tipo: "fotos"
  nova: Readonly<{ dataUrl: string; legenda: string }> | null
  legendaEditando: Readonly<{ id: string; texto: string }> | null
}>

export type RascunhoDeHorario = Readonly<{
  tipo: "horario"
  texto: string
  semana?: SemanaEmEdicao
}>
export type RascunhoDeBairros = Readonly<{ tipo: "bairros"; texto: string }>
export type RascunhoDeAtendimento = Readonly<{ tipo: "atendimento"; modos: readonly string[] }>
export type RascunhoDePagamento = Readonly<{ tipo: "pagamento"; formas: readonly string[] }>
export type RascunhoDeFerias = Readonly<{ tipo: "ferias"; volta: string }>
/** Sem o número: nem a parte pública nem a privada do telefone entram aqui. */
export type RascunhoDeTelefone = Readonly<{ tipo: "telefone"; publico: boolean }>
export type RascunhoDeAlcance = Readonly<{ tipo: "alcance"; ativo: boolean }>

export type RascunhoDeParte =
  | RascunhoDeFicha
  | RascunhoDeServicos
  | RascunhoDeFotos
  | RascunhoDeHorario
  | RascunhoDeBairros
  | RascunhoDeAtendimento
  | RascunhoDePagamento
  | RascunhoDeFerias
  | RascunhoDeTelefone
  | RascunhoDeAlcance

export type Rascunhos = Readonly<Partial<Record<ParteId, RascunhoDeParte>>>

const porConta = new Map<string, Rascunhos>()
const ouvintesPorConta = new Map<string, Set<() => void>>()

function avisarMudanca(escopo: string): void {
  for (const ouvinte of ouvintesPorConta.get(escopo) ?? []) ouvinte()
}

/** Quem lê os rascunhos desta conta é avisado quando o módulo muda (inclusive por limpeza de envio antigo). */
export function acompanharRascunhos(escopo: string, aoMudar: () => void): () => void {
  const ouvintes = ouvintesPorConta.get(escopo) ?? new Set<() => void>()
  ouvintes.add(aoMudar)
  ouvintesPorConta.set(escopo, ouvintes)
  return () => {
    ouvintes.delete(aoMudar)
    if (ouvintes.size === 0) ouvintesPorConta.delete(escopo)
  }
}

export function lerRascunhos(escopo: string): Rascunhos {
  return porConta.get(escopo) ?? {}
}

/** Guarda ou apaga a parte; apagar a última parte limpa a conta do mapa. */
export function guardarRascunhoDaParte(
  escopo: string,
  parte: ParteId,
  rascunho: RascunhoDeParte | null,
): Rascunhos {
  const copia: Partial<Record<ParteId, RascunhoDeParte>> = { ...lerRascunhos(escopo) }
  if (rascunho === null) delete copia[parte]
  else copia[parte] = rascunho
  const total = Object.keys(copia).length
  if (total === 0) porConta.delete(escopo)
  else porConta.set(escopo, copia)
  avisarMudanca(escopo)
  return copia
}

export function apagarRascunhoDaParte(escopo: string, parte: ParteId): Rascunhos {
  return guardarRascunhoDaParte(escopo, parte, null)
}

/** Ao sair da tela: some tudo o que era daquela conta. */
export function limparRascunhos(escopo: string): void {
  porConta.delete(escopo)
  avisarMudanca(escopo)
}

function mesmoValor(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const chavesA = Object.keys(a as object)
  const chavesB = Object.keys(b as object)
  if (chavesA.length !== chavesB.length) return false
  return chavesA.every(
    (chave) =>
      chave in (b as object) &&
      mesmoValor((a as Record<string, unknown>)[chave], (b as Record<string, unknown>)[chave]),
  )
}

export function rascunhosIguais(
  a: RascunhoDeParte | undefined,
  b: RascunhoDeParte | undefined,
): boolean {
  return mesmoValor(a, b)
}

/**
 * Apaga o rascunho da parte depois da confirmação só quando ele ainda é o
 * enviado; o que foi digitado durante o envio fica. Devolve `true` quando a
 * limpeza ocorreu (inclusive quando não havia rascunho a apagar).
 */
export function apagarRascunhoSeAindaFor(
  escopo: string,
  parte: ParteId,
  enviado: RascunhoDeParte | undefined,
): boolean {
  const atual = rascunhoDaParte(lerRascunhos(escopo), parte)
  if (!rascunhosIguais(atual, enviado)) return false
  if (atual !== undefined) apagarRascunhoDaParte(escopo, parte)
  return true
}

export function temRascunho(rascunhos: Rascunhos): boolean {
  return Object.keys(rascunhos).length > 0
}

export function rascunhoDaParte(rascunhos: Rascunhos, parte: "ficha"): RascunhoDeFicha | undefined
export function rascunhoDaParte(
  rascunhos: Rascunhos,
  parte: "servicos",
): RascunhoDeServicos | undefined
export function rascunhoDaParte(rascunhos: Rascunhos, parte: "fotos"): RascunhoDeFotos | undefined
export function rascunhoDaParte(
  rascunhos: Rascunhos,
  parte: "horario",
): RascunhoDeHorario | undefined
export function rascunhoDaParte(
  rascunhos: Rascunhos,
  parte: "bairros",
): RascunhoDeBairros | undefined
export function rascunhoDaParte(
  rascunhos: Rascunhos,
  parte: "atendimento",
): RascunhoDeAtendimento | undefined
export function rascunhoDaParte(
  rascunhos: Rascunhos,
  parte: "pagamento",
): RascunhoDePagamento | undefined
export function rascunhoDaParte(rascunhos: Rascunhos, parte: "ferias"): RascunhoDeFerias | undefined
export function rascunhoDaParte(
  rascunhos: Rascunhos,
  parte: "telefone",
): RascunhoDeTelefone | undefined
export function rascunhoDaParte(
  rascunhos: Rascunhos,
  parte: "alcance",
): RascunhoDeAlcance | undefined
export function rascunhoDaParte(rascunhos: Rascunhos, parte: ParteId): RascunhoDeParte | undefined
export function rascunhoDaParte(rascunhos: Rascunhos, parte: ParteId): RascunhoDeParte | undefined {
  const rascunho = rascunhos[parte]
  return rascunho?.tipo === parte ? rascunho : undefined
}
