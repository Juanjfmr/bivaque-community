import { useQuery } from "@tanstack/react-query"
import { lerSessao } from "./sessao"

export const CHAVE_DA_SESSAO = ["sessao"] as const

/** A sessão num só ponto do app: um erro fica como erro, com "Tentar de novo". */
export function useSessao() {
  return useQuery({ queryKey: CHAVE_DA_SESSAO, queryFn: lerSessao, retry: false })
}
