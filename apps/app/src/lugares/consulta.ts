import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query"
import {
  type FiltrosDeLugares,
  lerLugar,
  lerLugares,
  parametrosDosLugares,
} from "@/lib/dados/lugares"
import { escopoDaConta } from "@/src/sessao/cache"

/** A conta entra na chave: a lista de uma cidade nunca aparece para outra conta. */
export function useLugares(filtros: FiltrosDeLugares) {
  return useInfiniteQuery({
    queryKey: ["lugares", escopoDaConta(), "lista", String(parametrosDosLugares(filtros))],
    queryFn: ({ pageParam, signal }) => lerLugares(filtros, { pagina: pageParam, signal }),
    initialPageParam: 1,
    getNextPageParam: (ultima) => ultima.proximo,
    enabled: filtros.area !== "" || filtros.q.trim() !== "",
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    retry: false,
  })
}

export function useLugar(id: string) {
  return useQuery({
    queryKey: ["lugares", escopoDaConta(), "lugar", id],
    queryFn: ({ signal }) => lerLugar(id, { signal }),
    staleTime: 5 * 60_000,
    retry: false,
  })
}
