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

/**
 * Apaga o rascunho; com o texto enviado, só apaga se ele ainda for o atual, para
 * a confirmação de um envio não apagar texto novo digitado depois.
 */
export function apagarRascunhoDeResposta(
  cliente: QueryClient,
  escopo: string,
  perguntaId: string,
  enviado?: string,
): void {
  if (enviado !== undefined && lerRascunhoDeResposta(cliente, escopo, perguntaId) !== enviado) {
    return
  }
  cliente.removeQueries({ queryKey: chaveDoRascunhoDeResposta(escopo, perguntaId), exact: true })
}

/** A instância montada acompanha o rascunho no cache e avisa quando ele é apagado. */
export function acompanharRascunhoDeResposta(
  cliente: QueryClient,
  escopo: string,
  perguntaId: string,
  aoApagar: () => void,
): () => void {
  const chave = chaveDoRascunhoDeResposta(escopo, perguntaId)
  return cliente.getQueryCache().subscribe((evento) => {
    if (evento.type !== "removed") return
    const apagada: readonly unknown[] = evento.query.queryKey
    if (
      apagada.length === chave.length &&
      apagada.every((parte: unknown, i: number) => parte === chave[i])
    ) {
      aoApagar()
    }
  })
}
