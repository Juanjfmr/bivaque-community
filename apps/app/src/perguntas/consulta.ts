import { type QueryClient, useInfiniteQuery, useQuery } from "@tanstack/react-query"
import {
  buscarPergunta,
  type FiltroDePerguntas,
  type ListaDePerguntas,
  lerPerguntas,
  lerPerguntasSalvas,
} from "@/lib/dados/perguntas"
import { escopoDaConta } from "@/src/sessao/cache"

/** A conta e o filtro entram na chave: dado de uma conta nunca é lido pela outra. */
export function chaveDaLista(escopo: string, filtro: FiltroDePerguntas, topico = "") {
  return topico === ""
    ? (["perguntas", escopo, "lista", filtro] as const)
    : (["perguntas", escopo, "lista", filtro, topico] as const)
}

export function chaveDaPergunta(escopo: string, id: string) {
  return ["perguntas", escopo, "pergunta", id] as const
}

export function chaveDasSalvas(escopo: string) {
  return ["perguntas", escopo, "salvas"] as const
}

/** Relê as perguntas da Comunidade e as da própria pessoa em Você. */
export async function relerPerguntas(cliente: QueryClient, escopo: string): Promise<void> {
  await Promise.all([
    cliente.invalidateQueries({ queryKey: ["perguntas", escopo] }),
    cliente.invalidateQueries({ queryKey: ["voce", escopo, "minhas-perguntas"] }),
  ])
}

export function usePerguntas(filtro: FiltroDePerguntas, habilitada = true, topico = "") {
  const escopo = escopoDaConta()
  return useInfiniteQuery({
    queryKey: chaveDaLista(escopo, filtro, topico),
    queryFn: ({ signal, pageParam }) =>
      lerPerguntas({
        signal,
        filtro,
        topico,
        ...(pageParam !== null ? { depois: pageParam } : {}),
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.proximo ?? undefined,
    enabled: habilitada,
    retry: false,
    staleTime: 30_000,
  })
}

/** Ninguém perguntou nada na cidade: nada aberto, nada resolvido e nada a buscar. */
export function semNenhumaPergunta(paginas: readonly ListaDePerguntas[] | undefined): boolean {
  return (
    paginas !== undefined &&
    paginas.length > 0 &&
    paginas.every((pagina) => pagina.perguntas.length === 0) &&
    paginas[0]?.resolvidas === 0 &&
    paginas[paginas.length - 1]?.proximo === null
  )
}

/**
 * A cidade ainda sem perguntas. "Precisam de ajuda" não traz as da própria
 * pessoa, então elas são conferidas antes de dizer que não há nenhuma.
 */
export function useCidadeSemPerguntas(habilitada = true): { vazia: boolean; conferindo: boolean } {
  const ajuda = usePerguntas("ajuda", habilitada)
  const candidata = habilitada && semNenhumaPergunta(ajuda.data?.pages)
  const minhas = usePerguntas("minhas", candidata)
  return {
    vazia: candidata && semNenhumaPergunta(minhas.data?.pages),
    conferindo: candidata && minhas.isPending && minhas.fetchStatus !== "paused",
  }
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
