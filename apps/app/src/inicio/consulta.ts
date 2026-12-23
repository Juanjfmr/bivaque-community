import { useInfiniteQuery } from "@tanstack/react-query"
import { type InicioDaCidade, lerInicio } from "@/lib/dados/inicio"
import type { Lente } from "@/lib/lentes"
import { escopoDaConta } from "@/src/sessao/cache"

/** A conta entra na chave: dado de uma conta nunca é lido pela outra. */
export function chaveDoInicio(escopo: string, lente: Lente) {
  return ["inicio", escopo, lente] as const
}

function semRepetir<T extends { id: string }>(itens: readonly T[]): T[] {
  const vistos = new Set<string>()
  const saida: T[] = []
  for (const item of itens) {
    if (vistos.has(item.id)) continue
    vistos.add(item.id)
    saida.push(item)
  }
  return saida
}

/** Junta as páginas do Início sem repetir item; negócios e grupos só vêm na primeira. */
export function juntarInicio(paginas: readonly InicioDaCidade[]): InicioDaCidade | null {
  const primeira = paginas[0]
  const ultima = paginas[paginas.length - 1]
  if (primeira === undefined || ultima === undefined) return null
  return {
    ...primeira,
    perguntas: semRepetir(paginas.flatMap((pagina) => pagina.perguntas)),
    eventos: semRepetir(paginas.flatMap((pagina) => pagina.eventos)),
    anuncios: semRepetir(paginas.flatMap((pagina) => pagina.anuncios)),
    negocios: primeira.negocios,
    grupos: primeira.grupos,
    proximo: ultima.proximo,
    lente: ultima.lente,
    bairro: ultima.bairro,
  }
}

/**
 * Separa o erro da primeira página (troca a tela) do erro ao carregar a
 * próxima: página seguinte falha mantém os itens e o aviso junto do "Ver mais".
 */
export function erroDoInicio(
  temDados: boolean,
  estado: { readonly isError: boolean; readonly isFetchNextPageError: boolean },
): "geral" | "pagina" | null {
  if (!estado.isError) return null
  if (estado.isFetchNextPageError) return "pagina"
  return temDados ? null : "geral"
}

/**
 * Dados da consulta anterior que podem continuar na tela enquanto a lente nova
 * carrega. Só vale dentro da mesma conta: o escopo na chave impede que a conta
 * nova veja, mesmo por um instante, o que era da anterior.
 */
export function dadosAnterioresDaConta<T>(
  anterior: T | undefined,
  consultaAnterior: { readonly queryKey: readonly unknown[] } | undefined,
  escopo: string,
): T | undefined {
  if (anterior === undefined || consultaAnterior === undefined) return undefined
  const [nome, escopoAnterior] = consultaAnterior.queryKey
  return nome === "inicio" && escopoAnterior === escopo ? anterior : undefined
}

export function useInicio(lente: Lente) {
  const escopo = escopoDaConta()
  return useInfiniteQuery({
    queryKey: chaveDoInicio(escopo, lente),
    queryFn: ({ signal, pageParam }) => lerInicio({ signal, pagina: pageParam, lente }),
    initialPageParam: 1,
    getNextPageParam: (ultima) => ultima.proximo ?? undefined,
    placeholderData: (anterior, consultaAnterior) =>
      dadosAnterioresDaConta(anterior, consultaAnterior, escopo),
    retry: false,
    staleTime: 30_000,
  })
}
