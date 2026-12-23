import type { QueryClient } from "@tanstack/react-query"

/**
 * Rascunho da resposta em memória por conta e pergunta. Fica no cache do Query
 * (some ao sair da conta como qualquer dado da conta) e não no aparelho: é só
 * para não perder o texto ao alternar entre perguntas.
 */

export function chaveDoRascunhoDeResposta(escopo: string, perguntaId: string) {
  return ["rascunho-resposta", escopo, perguntaId] as const
}

export function lerRascunhoDeResposta(
  cliente: QueryClient,
  escopo: string,
  perguntaId: string,
): string {
  return cliente.getQueryData<string>(chaveDoRascunhoDeResposta(escopo, perguntaId)) ?? ""
}

export function guardarRascunhoDeResposta(
  cliente: QueryClient,
  escopo: string,
  perguntaId: string,
  texto: string,
): void {
  const chave = chaveDoRascunhoDeResposta(escopo, perguntaId)
  if (texto === "") {
    cliente.removeQueries({ queryKey: chave, exact: true })
    return
  }
  // Sem observador, o gcTime padrão de 5 min descartaria o rascunho em memória.
  cliente.setQueryDefaults(chave, { gcTime: Infinity })
  cliente.setQueryData(chave, texto)
}

export function apagarRascunhoDeResposta(
  cliente: QueryClient,
  escopo: string,
  perguntaId: string,
): void {
  cliente.removeQueries({ queryKey: chaveDoRascunhoDeResposta(escopo, perguntaId), exact: true })
}
