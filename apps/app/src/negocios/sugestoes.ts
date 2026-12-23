import { infiniteQueryOptions, type QueryClient, useInfiniteQuery } from "@tanstack/react-query"
import {
  listarMinhasSugestoes,
  type PaginaDeSugestoes,
  type SugestaoDeNegocio,
} from "@/lib/dados/sugestoes-negocio"
import { escopoDaConta } from "@/src/sessao/cache"

export type DadosDasSugestoes = Readonly<{
  sugestoes: readonly SugestaoDeNegocio[]
  proximo: string | null
}>

export function chaveDasSugestoes(escopo: string) {
  return ["negocios", escopo, "sugestoes"] as const
}

export function juntarSugestoes(paginas: readonly PaginaDeSugestoes[]): DadosDasSugestoes | null {
  const primeira = paginas[0]
  if (primeira === undefined) return null
  const vistos = new Set<string>()
  const sugestoes: SugestaoDeNegocio[] = []
  for (const pagina of paginas) {
    for (const sugestao of pagina.sugestoes) {
      if (vistos.has(sugestao.id)) continue
      vistos.add(sugestao.id)
      sugestoes.push(sugestao)
    }
  }
  const ultima = paginas[paginas.length - 1] ?? primeira
  return { sugestoes, proximo: ultima.proximo }
}

export function opcoesDasSugestoes(escopo: string) {
  return infiniteQueryOptions({
    queryKey: chaveDasSugestoes(escopo),
    queryFn: ({ signal, pageParam }) =>
      listarMinhasSugestoes({
        signal,
        ...(pageParam !== null ? { depois: pageParam } : {}),
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.proximo ?? undefined,
    retry: false,
    staleTime: 30_000,
  })
}

export function useMinhasSugestoes() {
  const escopo = escopoDaConta()
  return useInfiniteQuery(opcoesDasSugestoes(escopo))
}

/** Depois de enviar, a lista das próprias sugestões é relida. */
export function invalidarSugestoes(cliente: QueryClient, escopo: string): void {
  void cliente.invalidateQueries({ queryKey: chaveDasSugestoes(escopo) })
}
