import { infiniteQueryOptions, useInfiniteQuery } from "@tanstack/react-query"
import { type ChamadoDeAjuda, type ListaDeChamados, lerMeusChamados } from "@/lib/dados/ajuda"
import { escopoDaConta } from "@/src/sessao/cache"

/** Chave por conta: a conta A nunca lê os chamados da conta B no cache. */
export function chaveDosChamados(escopo: string) {
  return ["ajuda", escopo, "chamados"] as const
}

export function juntarChamados(paginas: readonly ListaDeChamados[]): ChamadoDeAjuda[] {
  const vistos = new Set<string>()
  const itens: ChamadoDeAjuda[] = []
  for (const pagina of paginas) {
    for (const chamado of pagina.chamados) {
      if (vistos.has(chamado.id)) continue
      vistos.add(chamado.id)
      itens.push(chamado)
    }
  }
  return itens
}

export function useMeusChamados() {
  const escopo = escopoDaConta()
  return useInfiniteQuery(
    infiniteQueryOptions({
      queryKey: chaveDosChamados(escopo),
      queryFn: ({ signal, pageParam }) =>
        lerMeusChamados({
          signal,
          ...(pageParam === null ? {} : { depois: pageParam }),
        }),
      initialPageParam: null as string | null,
      getNextPageParam: (ultima) => ultima.proximo ?? undefined,
      retry: false,
      staleTime: 30_000,
    }),
  )
}
