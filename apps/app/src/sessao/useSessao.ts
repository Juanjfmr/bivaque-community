import { useQuery } from "@tanstack/react-query"
import { CHAVE_DA_SESSAO } from "./cache"
import { lerSessao } from "./sessao"

export { CHAVE_DA_SESSAO }

/** A sessão num só ponto do app: um erro fica como erro, com "Tentar de novo". */
export function useSessao() {
  return useQuery({ queryKey: CHAVE_DA_SESSAO, queryFn: lerSessao, retry: false })
}

/**
 * O erro só ocupa a tela quando ainda não há sessão carregada. Falha
 * passageira ao reler mantém a tela que já está na frente; 401 continua sendo
 * saída porque `lerSessao` devolve visitante, não erro.
 */
export function falhaDaSessaoSemDado(sessao: {
  readonly data: unknown
  readonly isError: boolean
}): boolean {
  return sessao.isError && sessao.data === undefined
}
