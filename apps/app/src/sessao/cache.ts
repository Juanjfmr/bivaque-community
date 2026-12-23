import { QueryClient } from "@tanstack/react-query"

export const AVISO_DE_TROCA_DE_CONTA = "bivaque:autenticacao"

export type AlvoDeAviso = {
  addEventListener(tipo: string, ouvinte: () => void): void
  removeEventListener(tipo: string, ouvinte: () => void): void
}

export type ClienteDeCache = Pick<QueryClient, "resetQueries" | "removeQueries">

function alvoPadrao(): AlvoDeAviso | null {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") return null
  return window
}

/**
 * Devolve o cache ao estado inicial para a conta nova: as consultas ativas são
 * avisadas e relidas; as inativas somem, sem sobrar dado da conta anterior.
 */
export function limparCache(cliente: ClienteDeCache): void {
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
