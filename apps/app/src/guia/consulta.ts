import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useEffect } from "react"
import {
  type EntradaDoGuia,
  lerGuia,
  lerMinhasCorrecoes,
  lerSalvosDoGuia,
  lerVerbete,
  type VerbeteDoGuia,
} from "@/lib/dados/guia"
import { escopoDaConta } from "@/src/sessao/cache"
import { ehIdDoGuia } from "./id"

/** A conta entra em toda chave: dado de uma conta nunca é lido pela outra. */
export function chaveDaLista(escopo: string, termo: string, categoria: string | null) {
  return ["guia", escopo, "lista", termo, categoria] as const
}

export function chaveDoVerbete(escopo: string, id: string) {
  return ["guia", escopo, "verbete", id] as const
}

export function chaveDasCorrecoes(escopo: string, id: string) {
  return ["guia", escopo, "correcoes", id] as const
}

export function chaveDosSalvos(escopo: string) {
  return ["guia", escopo, "salvos"] as const
}

/** Página de outra cidade já basta para saber que o recorte mudou. */
export function cidadeMudouEntrePaginas(paginas: readonly Awaited<ReturnType<typeof lerGuia>>[]) {
  const primeira = paginas[0]
  if (primeira === undefined) return false
  return paginas.slice(1).some((pagina) => pagina.cidade !== primeira.cidade)
}

/**
 * Junta as páginas do cursor sem repetir referência. Página de outra cidade
 * não é somada: só vale a primeira, como no diretório de negócios.
 */
export function juntarGuia(paginas: readonly Awaited<ReturnType<typeof lerGuia>>[]) {
  const primeira = paginas[0]
  if (primeira === undefined) return null
  const compativeis = [primeira]
  for (const pagina of paginas.slice(1)) {
    if (pagina.cidade !== primeira.cidade) break
    compativeis.push(pagina)
  }
  const vistos = new Set<string>()
  const entradas: EntradaDoGuia[] = []
  for (const pagina of compativeis) {
    for (const entrada of pagina.entradas) {
      if (vistos.has(entrada.id)) continue
      vistos.add(entrada.id)
      entradas.push(entrada)
    }
  }
  const ultima = compativeis[compativeis.length - 1] ?? primeira
  const todas = compativeis.length === paginas.length
  return {
    entradas,
    cidade: primeira.cidade,
    proximo: todas ? ultima.proximo : primeira.proximo,
  }
}

export function opcoesDaLista(escopo: string, termo: string, categoria: string | null) {
  return infiniteQueryOptions({
    queryKey: chaveDaLista(escopo, termo, categoria),
    queryFn: ({ signal, pageParam }) =>
      lerGuia({
        signal,
        ...(termo !== "" ? { q: termo } : {}),
        ...(categoria !== null ? { categoria: categoria as never } : {}),
        ...(pageParam !== null ? { depois: pageParam } : {}),
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.proximo ?? undefined,
    retry: false,
    staleTime: 30_000,
  })
}

export function useGuia(termo: string, categoria: string | null) {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const consulta = useInfiniteQuery(opcoesDaLista(escopo, termo, categoria))
  const precisaRecomecar =
    consulta.data !== undefined && cidadeMudouEntrePaginas(consulta.data.pages)
  useEffect(() => {
    if (!precisaRecomecar) return
    void cliente.resetQueries({ queryKey: chaveDaLista(escopo, termo, categoria), exact: true })
  }, [precisaRecomecar, cliente, escopo, termo, categoria])
  return consulta
}

export function useVerbete(id: string) {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDoVerbete(escopo, id),
    queryFn: ({ signal }) => lerVerbete(id, { signal }),
    enabled: ehIdDoGuia(id),
    retry: false,
    staleTime: 30_000,
  })
}

export function useMinhasCorrecoes(id: string, habilitada: boolean) {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDasCorrecoes(escopo, id),
    queryFn: ({ signal }) => lerMinhasCorrecoes(id, { signal }),
    enabled: habilitada && ehIdDoGuia(id),
    retry: false,
    staleTime: 30_000,
  })
}

/** As referências do Guia salvas pela conta, para a tela de Salvos. */
export function useGuiaSalvosDaConta(ligada = true) {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDosSalvos(escopo),
    queryFn: ({ signal }) => lerSalvosDoGuia({ signal }),
    enabled: ligada,
    retry: false,
    staleTime: 30_000,
  })
}

export type { VerbeteDoGuia }
