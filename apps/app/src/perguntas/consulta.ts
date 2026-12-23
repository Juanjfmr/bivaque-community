import { useInfiniteQuery, useQuery } from "@tanstack/react-query"
import {
  buscarPergunta,
  type FiltroDePerguntas,
  lerPerguntas,
  lerPerguntasSalvas,
} from "@/lib/dados/perguntas"
import { escopoDaConta } from "@/src/sessao/cache"

/** A conta e o filtro entram na chave: dado de uma conta nunca é lido pela outra. */
export function chaveDaLista(escopo: string, filtro: FiltroDePerguntas) {
  return ["perguntas", escopo, "lista", filtro] as const
}

export function chaveDaPergunta(escopo: string, id: string) {
  return ["perguntas", escopo, "pergunta", id] as const
}

export function chaveDasSalvas(escopo: string) {
  return ["perguntas", escopo, "salvas"] as const
}

export function usePerguntas(filtro: FiltroDePerguntas, habilitada = true) {
  const escopo = escopoDaConta()
  return useInfiniteQuery({
    queryKey: chaveDaLista(escopo, filtro),
    queryFn: ({ signal, pageParam }) =>
      lerPerguntas({
        signal,
        filtro,
        ...(pageParam !== null ? { depois: pageParam } : {}),
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.proximo ?? undefined,
    enabled: habilitada,
    retry: false,
    staleTime: 30_000,
  })
}

export function usePergunta(id: string) {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDaPergunta(escopo, id),
    queryFn: ({ signal }) => buscarPergunta(id, { signal }),
    enabled: id !== "",
    retry: false,
    staleTime: 15_000,
  })
}

/** Os ids das perguntas que a pessoa segue; a lista só precisa saber quais são. */
export function usePerguntasSalvas() {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDasSalvas(escopo),
    queryFn: async ({ signal }) => (await lerPerguntasSalvas({ signal })).map((p) => p.id),
    retry: false,
    staleTime: 30_000,
  })
}
