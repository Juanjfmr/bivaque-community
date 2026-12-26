import { type QueryClient, useQuery } from "@tanstack/react-query"
import { lerCidadeConsulta } from "@/lib/dados/cidade"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { guardarRolagem } from "@/src/navegacao/rolagem"
import { CHAVE_DA_SESSAO, escopoDaConta } from "@/src/sessao/cache"

/** O que outra cidade abre para consulta: Guia e desapegos. A conta entra na chave. */
export function useCidade(id: string) {
  return useQuery({
    queryKey: ["cidade", escopoDaConta(), id],
    queryFn: ({ signal }) => lerCidadeConsulta(id, { signal }),
    enabled: id !== "",
    retry: false,
    staleTime: 60_000,
  })
}

export function caminhoDaCidade(id: string): string {
  return caminhoComParametros("cidade", { id }) ?? "/"
}

/** O endereço da mudança, já com a cidade de destino. */
export function caminhoDaMudancaPara(id: string): string {
  return `/voce?opcao=cidade&mudar=${encodeURIComponent(id)}`
}

/** Mudou de cidade: nada do que foi lido na antiga pode aparecer como se fosse da nova. */
export function esquecerCidadeAnterior(cliente: QueryClient): void {
  const foraDaSessao = (consulta: { queryKey: readonly unknown[] }) =>
    consulta.queryKey[0] !== CHAVE_DA_SESSAO[0]
  void cliente.cancelQueries({ predicate: foraDaSessao })
  cliente.removeQueries({ type: "inactive", predicate: foraDaSessao })
  void cliente.resetQueries({ predicate: foraDaSessao })
  for (const caminho of ["/", "/comunidade", "/negocios"]) guardarRolagem(caminho, 0)
}
