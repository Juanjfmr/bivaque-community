import { QueryClient } from "@tanstack/react-query"

export const AVISO_DE_TROCA_DE_CONTA = "bivaque:autenticacao"

const CHAVE_DO_ESCOPO = "bivaque:conta-escopo"
let escopoEmMemoria = ""

export type AlvoDeAviso = {
  addEventListener(tipo: string, ouvinte: () => void): void
  removeEventListener(tipo: string, ouvinte: () => void): void
}

export type ClienteDeCache = Pick<QueryClient, "resetQueries" | "removeQueries">

function alvoPadrao(): AlvoDeAviso | null {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") return null
  return window
}

function armazenamentoPadrao(): Storage | null {
  if (typeof window === "undefined") return null
  try {
    return "localStorage" in window ? window.localStorage : null
  } catch {
    return null
  }
}

function novoEscopo(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

/**
 * Escopo opaco da conta neste aparelho. Fica no armazenamento local para a
 * mesma conta continuar com os mesmos dados depois de recarregar; a troca de
 * conta e a saída chamam `trocarEscopoDaConta`, então a conta nova nunca lê o
 * escopo (nem o cache, nem as buscas recentes) da anterior.
 */
export function escopoDaConta(armazenamento: Storage | null = armazenamentoPadrao()): string {
  if (armazenamento === null) {
    if (escopoEmMemoria === "") escopoEmMemoria = novoEscopo()
    return escopoEmMemoria
  }
  try {
    const atual = armazenamento.getItem(CHAVE_DO_ESCOPO)
    if (atual !== null && atual !== "") return atual
    const novo = novoEscopo()
    armazenamento.setItem(CHAVE_DO_ESCOPO, novo)
    return novo
  } catch {
    if (escopoEmMemoria === "") escopoEmMemoria = novoEscopo()
    return escopoEmMemoria
  }
}

/** Invalida o escopo da conta atual; a próxima leitura já pertence à conta nova. */
export function trocarEscopoDaConta(armazenamento: Storage | null = armazenamentoPadrao()): void {
  escopoEmMemoria = ""
  if (armazenamento === null) return
  try {
    armazenamento.removeItem(CHAVE_DO_ESCOPO)
  } catch {
    // Aparelho sem armazenamento: o escopo em memória já foi trocado.
  }
}

/**
 * Devolve o cache ao estado inicial para a conta nova: as consultas ativas são
 * avisadas e relidas; as inativas somem, sem sobrar dado da conta anterior.
 */
export function limparCache(cliente: ClienteDeCache): void {
  trocarEscopoDaConta()
  void cliente.resetQueries()
  cliente.removeQueries({ type: "inactive" })
}

/** Limpa o cache do Query quando a conta muda (entrar, trocar ou sair). */
export function limparCacheAoMudarConta(
  cliente: ClienteDeCache,
  alvo: AlvoDeAviso | null = alvoPadrao(),
): () => void {
  if (alvo === null) return () => {}
  const ouvinte = () => limparCache(cliente)
  alvo.addEventListener(AVISO_DE_TROCA_DE_CONTA, ouvinte)
  return () => alvo.removeEventListener(AVISO_DE_TROCA_DE_CONTA, ouvinte)
}

export function criarClienteDeQuery(): QueryClient {
  const cliente = new QueryClient()
  limparCacheAoMudarConta(cliente)
  return cliente
}

export function avisarMudancaDeSessao(): void {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new Event(AVISO_DE_TROCA_DE_CONTA))
  }
}
