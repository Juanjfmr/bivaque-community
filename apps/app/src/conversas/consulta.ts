import { infiniteQueryOptions, useInfiniteQuery, useQuery } from "@tanstack/react-query"
import {
  buscarConversa,
  type Caixa,
  type DetalheDaConversa,
  lerConversas,
} from "@/lib/dados/conversas"
import { lerBloqueados, type PessoaBloqueada } from "@/lib/dados/voce"
import { escopoDaConta } from "@/src/sessao/cache"
import { INTERVALO_DE_ATUALIZACAO, intervaloDeAtualizacao, reconsultaEmFoco } from "./estado"
import { useTelaVisivel } from "./visivel"

/** O escopo da conta entra na chave: a conta A nunca lê o cache da conta B. */
export function chaveDaCaixa(escopo: string) {
  return ["conversas", escopo, "caixa"] as const
}
export function chaveDaConversa(escopo: string, id: string) {
  return ["conversas", escopo, "conversa", id] as const
}
export function chaveDosBloqueios(escopo: string) {
  return ["conversas", escopo, "bloqueios"] as const
}

/**
 * Junta as páginas da caixa sem repetir conversa. A contagem de não lidas vem
 * do servidor e vale para o destinatário inteiro, não para a página.
 */
export function juntarCaixa(paginas: readonly Caixa[]): Caixa | null {
  const primeira = paginas[0]
  if (primeira === undefined) return null
  const vistos = new Set<string>()
  const conversas: Caixa["conversas"][number][] = []
  for (const pagina of paginas) {
    for (const conversa of pagina.conversas) {
      if (vistos.has(conversa.id)) continue
      vistos.add(conversa.id)
      conversas.push(conversa)
    }
  }
  const ultima = paginas.at(-1) ?? primeira
  return { conversas, proximo: ultima.proximo, porLer: primeira.porLer }
}

export function opcoesDaCaixa(escopo: string, visivel = true) {
  return infiniteQueryOptions({
    queryKey: chaveDaCaixa(escopo),
    queryFn: ({ signal, pageParam }) =>
      lerConversas({
        signal,
        ...(pageParam === null ? {} : { depois: pageParam }),
      }),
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

export function useCaixaDeConversas() {
  const escopo = escopoDaConta()
  const visivel = useTelaVisivel()
  return useInfiniteQuery(opcoesDaCaixa(escopo, visivel))
}

export function useConversa(id: string) {
  const escopo = escopoDaConta()
  const visivel = useTelaVisivel()
  return useQuery({
    queryKey: chaveDaConversa(escopo, id),
    queryFn: ({ signal }): Promise<DetalheDaConversa> => buscarConversa(id, { signal }),
    enabled: id !== "",
    retry: false,
    staleTime: 10_000,
    refetchOnWindowFocus: reconsultaEmFoco,
    refetchOnReconnect: reconsultaEmFoco,
    refetchInterval: (consulta) =>
      intervaloDeAtualizacao(visivel, INTERVALO_DE_ATUALIZACAO, consulta.state.error),
  })
}

/** Quem EU bloqueei. O bloqueio feito pela outra pessoa nunca chega ao cliente. */
export function useMeusBloqueios() {
  const escopo = escopoDaConta()
  return useQuery<readonly PessoaBloqueada[]>({
    queryKey: chaveDosBloqueios(escopo),
    queryFn: ({ signal }) => lerBloqueados({ signal }),
    retry: false,
    staleTime: 30_000,
  })
}
