import { infiniteQueryOptions, useInfiniteQuery } from "@tanstack/react-query"
import { type ListaDeAvisos, lerAvisos } from "@/lib/dados/avisos"
import {
  INTERVALO_DE_ATUALIZACAO,
  intervaloDeAtualizacao,
  reconsultaEmFoco,
} from "@/src/conversas/estado"
import { useTelaVisivel } from "@/src/conversas/visivel"
import { escopoDaConta } from "@/src/sessao/cache"

/** O escopo da conta entra na chave: a conta A nunca lê os avisos da conta B. */
export function chaveDosAvisos(escopo: string) {
  return ["avisos", escopo, "lista"] as const
}

/**
 * Junta as páginas sem repetir grupo. O servidor agrupa por tipo, ação e alvo;
 * um grupo que cruza a borda da página pode voltar na página seguinte com a
 * contagem parcial, e a caixa mostra o grupo uma vez só.
 */
export function juntarAvisos(paginas: readonly ListaDeAvisos[]): ListaDeAvisos | null {
  const primeira = paginas[0]
  if (primeira === undefined) return null
  const vistos = new Set<string>()
  const avisos: ListaDeAvisos["avisos"][number][] = []
  for (const pagina of paginas) {
    for (const aviso of pagina.avisos) {
      if (vistos.has(aviso.grupo)) continue
      vistos.add(aviso.grupo)
      avisos.push(aviso)
    }
  }
  const ultima = paginas.at(-1) ?? primeira
  return { avisos, proximo: ultima.proximo, naoLidos: primeira.naoLidos }
}

export function opcoesDosAvisos(escopo: string, visivel = true) {
  return infiniteQueryOptions({
    queryKey: chaveDosAvisos(escopo),
    queryFn: ({ signal, pageParam }) =>
      lerAvisos({ signal, ...(pageParam === null ? {} : { depois: pageParam }) }),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.proximo ?? undefined,
    retry: false,
    staleTime: 15_000,
    refetchOnWindowFocus: reconsultaEmFoco,
    refetchOnReconnect: reconsultaEmFoco,
    refetchInterval: (consulta) =>
      intervaloDeAtualizacao(visivel, INTERVALO_DE_ATUALIZACAO, consulta.state.error),
  })
}

export function useListaDeAvisos() {
  const escopo = escopoDaConta()
  const visivel = useTelaVisivel()
  return useInfiniteQuery(opcoesDosAvisos(escopo, visivel))
}
