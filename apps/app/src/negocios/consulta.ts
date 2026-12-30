import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query"
import { buscarNegocio, type ListaDeNegocios, lerNegocios } from "@/lib/dados/negocios"
import { escopoDaConta } from "@/src/sessao/cache"
import { ehIdDeNegocio } from "./id"

/** A conta, o recorte de categoria e o id entram na chave: dado de uma conta nunca é lido pela outra. */
export function chaveDaLista(escopo: string, categoria: string | null) {
  return ["negocios", escopo, "lista", categoria] as const
}

export function chaveDaFicha(escopo: string, id: string) {
  return ["negocios", escopo, "ficha", id] as const
}

function ordenarPorNome(negocios: readonly ListaDeNegocios["negocios"][number][]) {
  return [...negocios].sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }),
  )
}

/**
 * Junta as páginas da listagem sem repetir item (o cursor pode reapresentar um
 * id), mantendo a ordem por nome que o app promete. Página de outra cidade não
 * é somada: só vale a primeira.
 */
export function juntarNegocios(paginas: readonly ListaDeNegocios[]): ListaDeNegocios | null {
  const primeira = paginas[0]
  if (primeira === undefined) return null
  const compativeis: ListaDeNegocios[] = [primeira]
  for (const pagina of paginas.slice(1)) {
    if (pagina.cidade !== primeira.cidade) break
    compativeis.push(pagina)
  }
  const vistos = new Set<string>()
  const negocios: ListaDeNegocios["negocios"][number][] = []
  for (const pagina of compativeis) {
    for (const negocio of pagina.negocios) {
      if (vistos.has(negocio.id)) continue
      vistos.add(negocio.id)
      negocios.push(negocio)
    }
  }
  const ultima = compativeis[compativeis.length - 1] ?? primeira
  const todas = compativeis.length === paginas.length
  return {
    negocios: ordenarPorNome(negocios),
    categorias: primeira.categorias,
    cidade: primeira.cidade,
    comFotos: primeira.comFotos,
    proximo: todas ? ultima.proximo : primeira.proximo,
  }
}

export function opcoesDaLista(escopo: string, categoria: string | null) {
  return infiniteQueryOptions({
    queryKey: chaveDaLista(escopo, categoria),
    queryFn: ({ signal, pageParam }) =>
      lerNegocios({
        signal,
        lote: true,
        ...(categoria !== null ? { categoria } : {}),
        ...(pageParam !== null ? { depois: pageParam } : {}),
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.proximo ?? undefined,
    retry: false,
    staleTime: 30_000,
  })
}

export function useNegocios(categoria: string | null) {
  const escopo = escopoDaConta()
  return useInfiniteQuery(opcoesDaLista(escopo, categoria))
}

export function opcoesDaFicha(escopo: string, id: string) {
  return queryOptions({
    queryKey: chaveDaFicha(escopo, id),
    queryFn: ({ signal }) => buscarNegocio(id, { signal }),
    retry: false,
    staleTime: 30_000,
  })
}

export function useNegocio(id: string) {
  return useQuery({ ...opcoesDaFicha(escopoDaConta(), id), enabled: ehIdDeNegocio(id) })
}
