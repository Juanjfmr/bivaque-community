import { queryOptions } from "@tanstack/react-query"
import { FalhaDaEntrada, pedir } from "./abertura"

/**
 * Quem atende a cada atalho, para a frase embaixo do número. "Comprar usado" e o
 * que a pessoa escreveu ficam de fora: o servidor só conta pedidos desta lista, e o
 * texto dela não sai do aparelho antes da conta.
 */
export const QUEM_ATENDE: Readonly<Record<string, string>> = {
  aparelho: "Quem cuida de aparelhos e ar",
  conserto: "Quem conserta em casa",
  faxina: "Quem faz faxina e limpeza",
  comida: "Quem faz bolo, lanche e marmita",
  frete: "Quem faz frete e mudança",
  festa: "Quem ajuda na festa",
  beleza: "Quem cuida de cabelo e unhas",
}

/** Quantos negócios da cidade atendem ao pedido, antes da conta (F01 R10). */
export async function contarOpcoes(cidadeIbge: string, precisa: string): Promise<number> {
  const busca = new URLSearchParams({ cidade: cidadeIbge, pedido: precisa })
  const { status, corpo } = await pedir(`opcoes?${busca}`)
  const total = corpo["total"]
  if (status !== 200 || typeof total !== "number" || !Number.isInteger(total) || total < 0) {
    throw new FalhaDaEntrada("contagem-indisponivel", status)
  }
  return total
}

export function consultaDeOpcoes(cidadeIbge: string, precisa: string) {
  return queryOptions({
    queryKey: ["entrada", "opcoes", cidadeIbge, precisa],
    queryFn: () => contarOpcoes(cidadeIbge, precisa),
    enabled: cidadeIbge !== "" && Object.hasOwn(QUEM_ATENDE, precisa),
    retry: false,
    staleTime: 5 * 60_000,
  })
}
