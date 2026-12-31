import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query"
import { type ListaDeAvisos, lerAvisos } from "@/lib/dados/avisos"
import { intervaloDeAtualizacao, reconsultaEmFoco } from "@/src/conversas/estado"
import { useTelaVisivel } from "@/src/conversas/visivel"
import { escopoDaConta } from "@/src/sessao/cache"

/** O sino não é a caixa aberta: um minuto basta. */
const INTERVALO_DO_SINO = 60_000

type EstadoDoSino = Pick<ListaDeAvisos, "naoLidos" | "silencio">

export function chaveDoSino(escopo: string) {
  return ["avisos", escopo, "sino"] as const
}

export function opcoesDoSino(escopo: string, visivel = true) {
  return queryOptions({
    queryKey: chaveDoSino(escopo),
    queryFn: async ({ signal }): Promise<EstadoDoSino> => {
      const { naoLidos, silencio } = await lerAvisos({ signal, limite: "1" })
      return { naoLidos, silencio: silencio === true }
    },
    retry: false,
    staleTime: 5_000,
    refetchOnWindowFocus: reconsultaEmFoco,
    refetchOnReconnect: reconsultaEmFoco,
    refetchInterval: (consulta) =>
      intervaloDeAtualizacao(visivel, INTERVALO_DO_SINO, consulta.state.error),
  })
}

/** Quantas o sino anuncia: nada no silêncio, e nada enquanto o servidor não disser. */
export function naoLidasDoSino(estado: EstadoDoSino | undefined): number {
  return estado === undefined || estado.silencio === true ? 0 : estado.naoLidos
}

export function useNaoLidasDoSino(): number {
  const consulta = useQuery(opcoesDoSino(escopoDaConta(), useTelaVisivel()))
  return naoLidasDoSino(consulta.data)
}

/** Marcou como lida: desce pelo número do servidor, e uma leitura em voo não o desfaz. */
export async function descontarDoSino(
  cliente: QueryClient,
  escopo: string,
  atualizados: number,
): Promise<void> {
  const chave = chaveDoSino(escopo)
  await cliente.cancelQueries({ queryKey: chave })
  cliente.setQueryData<EstadoDoSino>(chave, (atual) =>
    atual === undefined ? atual : { ...atual, naoLidos: Math.max(0, atual.naoLidos - atualizados) },
  )
}
