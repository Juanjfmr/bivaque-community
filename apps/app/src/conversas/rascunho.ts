import type { QueryClient } from "@tanstack/react-query"

/**
 * Rascunho da mensagem em memória por conta e conversa. Fica no cache do Query
 * (some ao sair da conta como qualquer dado da conta), nunca no aparelho:
 * alternar de conversa ou voltar não perde o texto, e outra conta não o lê.
 */

export function chaveDoRascunhoDeMensagem(escopo: string, conversaId: string) {
  return ["rascunho-mensagem", escopo, conversaId] as const
}

export function lerRascunhoDeMensagem(
  cliente: QueryClient,
  escopo: string,
  conversaId: string,
): string {
  return cliente.getQueryData<string>(chaveDoRascunhoDeMensagem(escopo, conversaId)) ?? ""
}

export function guardarRascunhoDeMensagem(
  cliente: QueryClient,
  escopo: string,
  conversaId: string,
  texto: string,
): void {
  const chave = chaveDoRascunhoDeMensagem(escopo, conversaId)
  if (texto === "") {
    cliente.removeQueries({ queryKey: chave, exact: true })
    return
  }
  // Sem observador, o gcTime padrão de 5 min descartaria o rascunho em memória.
  cliente.setQueryDefaults(chave, { gcTime: Infinity })
  cliente.setQueryData(chave, texto)
}

/**
 * Apaga o rascunho; com o texto enviado, só apaga se ainda for o atual, para a
 * confirmação de um envio não apagar texto novo digitado depois.
 */
export function apagarRascunhoDeMensagem(
  cliente: QueryClient,
  escopo: string,
  conversaId: string,
  enviado?: string,
): void {
  if (enviado !== undefined && lerRascunhoDeMensagem(cliente, escopo, conversaId) !== enviado) {
    return
  }
  cliente.removeQueries({ queryKey: chaveDoRascunhoDeMensagem(escopo, conversaId), exact: true })
}

/**
 * A instância montada acompanha o rascunho no cache: quando a conta muda e o
 * cache é limpo, o campo também esvazia.
 */
export function acompanharRascunhoDeMensagem(
  cliente: QueryClient,
  escopo: string,
  conversaId: string,
  aoApagar: () => void,
): () => void {
  const chave = chaveDoRascunhoDeMensagem(escopo, conversaId)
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
