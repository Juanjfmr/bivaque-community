import { infiniteQueryOptions, useInfiniteQuery, useQuery } from "@tanstack/react-query"
import {
  type AnuncioDetalhado,
  buscarAnuncio,
  type ListaDoMercado,
  lerMercado,
  lerMeusAnuncios,
} from "@/lib/dados/mercado"
import { escopoDaConta } from "@/src/sessao/cache"
import {
  FILTROS_DOS_DESAPEGOS_VAZIOS,
  type FiltrosDosDesapegos,
  filtrosParaConsulta,
  urlDosDesapegos,
} from "./filtros-url"

/** A conta e os filtros entram na chave: dado de uma conta nunca é lido pela outra. */
export function chaveDaLista(escopo: string, filtros: FiltrosDosDesapegos) {
  return ["desapegos", escopo, "lista", urlDosDesapegos(filtros)] as const
}

export function chaveDoAnuncio(escopo: string, id: string) {
  return ["desapegos", escopo, "anuncio", id] as const
}

/**
 * Junta as páginas da lista sem repetir item (o cursor pode reapresentar um
 * id). Página de outra cidade não é somada: só vale a primeira.
 */
export function juntarDesapegos(paginas: readonly ListaDoMercado[]): ListaDoMercado | null {
  const primeira = paginas[0]
  if (primeira === undefined) return null
  const compativeis: ListaDoMercado[] = [primeira]
  for (const pagina of paginas.slice(1)) {
    if (pagina.cidade !== primeira.cidade) break
    compativeis.push(pagina)
  }
  const vistos = new Set<string>()
  const anuncios: ListaDoMercado["anuncios"][number][] = []
  for (const pagina of compativeis) {
    for (const anuncio of pagina.anuncios) {
      if (vistos.has(anuncio.id)) continue
      vistos.add(anuncio.id)
      anuncios.push(anuncio)
    }
  }
  const ultima = compativeis[compativeis.length - 1] ?? primeira
  const todas = compativeis.length === paginas.length
  return {
    anuncios,
    proximo: todas ? ultima.proximo : primeira.proximo,
    cidade: primeira.cidade,
  }
}

export function opcoesDaLista(escopo: string, filtros: FiltrosDosDesapegos) {
  const consulta = filtrosParaConsulta(filtros)
  return infiniteQueryOptions({
    queryKey: chaveDaLista(escopo, filtros),
    queryFn: ({ signal, pageParam }) =>
      lerMercado({ ...consulta, ...(pageParam !== null ? { depois: pageParam } : {}) }, { signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.proximo ?? undefined,
    retry: false,
    staleTime: 30_000,
  })
}

export function useDesapegos(filtros: FiltrosDosDesapegos, habilitada = true) {
  const escopo = escopoDaConta()
  return useInfiniteQuery({ ...opcoesDaLista(escopo, filtros), enabled: habilitada })
}

/** A cidade ainda não tem desapego na lista. Na falha não dá para saber: não é vazia. */
export function useCidadeSemDesapegos(habilitada: boolean): boolean {
  const todos = useDesapegos(FILTROS_DOS_DESAPEGOS_VAZIOS, habilitada)
  return habilitada && !todos.isError && !todos.data?.pages.some(({ anuncios }) => anuncios.length)
}

/** Os próprios desapegos fora da lista por prazo; falha aqui não aparece, é só um lembrete. */
export function useMeusVencidos(ligado: boolean) {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: ["desapegos", escopo, "vencidos"],
    queryFn: ({ signal }) => lerMeusAnuncios({ signal, vencidos: true }),
    enabled: ligado,
    retry: false,
    staleTime: 60_000,
  })
}

export function useAnuncio(id: string) {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDoAnuncio(escopo, id),
    queryFn: ({ signal }): Promise<AnuncioDetalhado> => buscarAnuncio(id, { signal }),
    enabled: id !== "",
    retry: false,
    staleTime: 15_000,
  })
}
