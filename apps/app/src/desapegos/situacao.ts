import type { QueryClient } from "@tanstack/react-query"
import type { AnuncioDetalhado } from "@/lib/dados/mercado"
import { chaveDoAnuncio } from "./consulta"

/**
 * A situação nova no detalhe em cache: o marcador de doado é derivado do
 * preço zero e da situação `sold`, sem estado novo no banco.
 */
export function atualizarSituacaoNoCache(
  cliente: QueryClient,
  escopo: string,
  id: string,
  status: string,
  precoCents: number | null,
): void {
  cliente.setQueryData<AnuncioDetalhado>(chaveDoAnuncio(escopo, id), (anterior) => {
    if (anterior === undefined || anterior.id !== id) return anterior
    return { ...anterior, status, doado: status === "sold" && precoCents === 0 }
  })
}
