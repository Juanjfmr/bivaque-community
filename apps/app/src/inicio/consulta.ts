import { type QueryClient, useInfiniteQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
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

/** A página seguinte só soma se for o mesmo recorte (cidade, lente e bairro) da primeira. */
export function mesmoRecorte(primeira: InicioDaCidade, pagina: InicioDaCidade): boolean {
  return (
    pagina.cidade === primeira.cidade &&
    pagina.lente === primeira.lente &&
    pagina.bairro === primeira.bairro
  )
}

export function recorteMudou(paginas: readonly InicioDaCidade[]): boolean {
  const primeira = paginas[0]
  if (primeira === undefined) return false
  return paginas.slice(1).some((pagina) => !mesmoRecorte(primeira, pagina))
}

/**
 * Junta as páginas do Início sem repetir item; negócios e grupos só vêm na
 * primeira. Página com outro recorte não é juntada: só vale a página 1.
 */
export function juntarInicio(paginas: readonly InicioDaCidade[]): InicioDaCidade | null {
  const primeira = paginas[0]
  if (primeira === undefined) return null
  const compativeis: InicioDaCidade[] = [primeira]
  for (const pagina of paginas.slice(1)) {
    if (!mesmoRecorte(primeira, pagina)) break
    compativeis.push(pagina)
  }
  const ultima = compativeis[compativeis.length - 1] ?? primeira
  const todas = compativeis.length === paginas.length
  return {
    ...primeira,
    perguntas: semRepetir(compativeis.flatMap((pagina) => pagina.perguntas)),
    eventos: semRepetir(compativeis.flatMap((pagina) => pagina.eventos)),
    anuncios: semRepetir(compativeis.flatMap((pagina) => pagina.anuncios)),
    negocios: primeira.negocios,
    grupos: primeira.grupos,
    proximo: todas ? ultima.proximo : primeira.proximo,
    lente: primeira.lente,
    bairro: primeira.bairro,
  }
}

function iniciosConfirmados(cliente: QueryClient, escopo: string) {
  return cliente
    .getQueryCache()
    .findAll({ queryKey: ["inicio", escopo] })
    .flatMap((consulta) => {
      const dados = consulta.state.data as
        | { readonly pages?: readonly InicioDaCidade[] }
        | undefined
      const pagina = dados?.pages?.[0]
      return pagina === undefined ? [] : [{ pagina, atualizadoEm: consulta.state.dataUpdatedAt }]
    })
    .sort((a, b) => b.atualizadoEm - a.atualizadoEm)
}

/**
 * Último bairro confirmado da conta no cache do Início; mantém o seletor de
 * lente à mão quando a troca de lente falha.
 */
export function bairroConfirmado(cliente: QueryClient, escopo: string): string | null {
  return iniciosConfirmados(cliente, escopo)[0]?.pagina.bairro ?? null
}

/** Último Início lido no cache da conta, para reusar o bairro sem nova chamada. */
export function inicioConfirmado(cliente: QueryClient, escopo: string): InicioDaCidade | null {
  return iniciosConfirmados(cliente, escopo)[0]?.pagina ?? null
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
  const cliente = useQueryClient()
  const consulta = useInfiniteQuery({
    queryKey: chaveDoInicio(escopo, lente),
    queryFn: ({ signal, pageParam }) => lerInicio({ signal, pagina: pageParam, lente }),
    initialPageParam: 1,
    getNextPageParam: (ultima) => ultima.proximo ?? undefined,
    placeholderData: (anterior, consultaAnterior) =>
      dadosAnterioresDaConta(anterior, consultaAnterior, escopo),
    retry: false,
    staleTime: 30_000,
  })

  const precisaRecomecar = consulta.data !== undefined && recorteMudou(consulta.data.pages)
  useEffect(() => {
    if (!precisaRecomecar) return
    void cliente.resetQueries({ queryKey: chaveDoInicio(escopo, lente), exact: true })
  }, [precisaRecomecar, cliente, escopo, lente])

  return consulta
}
