import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef } from "react"
import { buscarNaCidade } from "@/lib/dados/inicio"
import { escopoDaConta } from "@/src/sessao/cache"

/** Espera curta ao digitar antes de consultar a cidade. */
export const ESPERA_DA_BUSCA_MS = 300

/** A conta e o termo entram na chave: resultado velho nunca cobre o termo novo. */
export function chaveDaBusca(escopo: string, termo: string) {
  return ["busca", escopo, termo] as const
}

/** Cancela o pedido do termo anterior; o `signal` da consulta é abortado. */
export function cancelarBusca(cliente: QueryClient, escopo: string, termo: string): Promise<void> {
  return cliente.cancelQueries({ queryKey: chaveDaBusca(escopo, termo), exact: true })
}

export function useBusca(termo: string) {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const anterior = useRef<string | null>(null)

  useEffect(() => {
    const antigo = anterior.current
    if (antigo !== null && antigo !== termo) void cancelarBusca(cliente, escopo, antigo)
    anterior.current = termo
  }, [termo, escopo, cliente])

  useEffect(
    () => () => {
      const atual = anterior.current
      if (atual !== null && atual !== "") void cancelarBusca(cliente, escopo, atual)
    },
    [cliente, escopo],
  )

  return useQuery({
    queryKey: chaveDaBusca(escopo, termo),
    queryFn: ({ signal }) => buscarNaCidade(termo, { signal }),
    enabled: termo !== "",
    retry: false,
    staleTime: 30_000,
  })
}
