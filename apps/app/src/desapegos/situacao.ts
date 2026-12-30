import type { QueryClient } from "@tanstack/react-query"
import type { AnuncioDetalhado } from "@/lib/dados/mercado"
import { chaveDoAnuncio } from "./consulta"

/** Relê a lista da cidade, o detalhe e os desapegos da própria pessoa em Você. */
export async function relerDesapegos(cliente: QueryClient, escopo: string): Promise<void> {
  await Promise.all([
    cliente.invalidateQueries({ queryKey: ["desapegos", escopo] }),
    cliente.invalidateQueries({ queryKey: ["voce", escopo, "meus-desapegos"] }),
  ])
}

/** O anúncio saiu do servidor: nada dele pode continuar no cache da conta. */
export function esquecerAnuncio(cliente: QueryClient, escopo: string, id: string): void {
  cliente.removeQueries({ queryKey: chaveDoAnuncio(escopo, id), exact: true })
  void relerDesapegos(cliente, escopo)
  void cliente.invalidateQueries({ queryKey: ["voce", escopo, "desapegos-salvos"] })
}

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
