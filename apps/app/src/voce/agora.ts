import { type QueryClient, queryOptions, useQuery, useQueryClient } from "@tanstack/react-query"
import { type AvisoRecebido, lerAvisos, marcarGrupoLido } from "@/lib/dados/avisos"
import { chaveDosAvisos } from "@/src/avisos/consulta"
import { caminhoDoAviso, type DestinoDoAviso } from "@/src/avisos/destino"
import { descontarDoSino } from "@/src/avisos/sino"
import { escopoDaConta } from "@/src/sessao/cache"

/** O que a pessoa pode resolver agora, tirado dos avisos ainda não lidos (F10 R2). */
export type ItemDoAgora = Readonly<{
  aviso: AvisoRecebido
  titulo: string
  texto: string
  destino: DestinoDoAviso
}>

const POR_TIPO = 2

export function chaveDoAgora(escopo: string) {
  return ["avisos", escopo, "agora"] as const
}

const alvoDoLembrete = ({ grupo }: AvisoRecebido) => grupo.split("|")[2]

/**
 * Na ordem: o que apareceu, respostas, "deu certo?", "já vendeu?" e o passo da mudança.
 * Aviso sem assunto (o anúncio já saiu) ou sem tela não pede nada: fica só em Notificações.
 */
export function itensDoAgora(avisos: readonly AvisoRecebido[]): readonly ItemDoAgora[] {
  const itens = avisos.flatMap((aviso): ItemDoAgora[] => {
    const destino = caminhoDoAviso(aviso.destino)
    if (aviso.lida || aviso.assunto === null || destino === null) return []
    return [{ aviso, titulo: aviso.texto, texto: aviso.assunto, destino }]
  })
  const lembretes = (alvo: string) =>
    itens.filter(({ aviso }) => aviso.tipo === "reminder" && alvoDoLembrete(aviso) === alvo)
  const perguntas = new Set<string>()
  return [
    ...itens.filter(({ aviso }) => aviso.tipo === "wanted_item").slice(0, POR_TIPO),
    ...itens.filter(({ aviso, destino }) => {
      if (aviso.tipo !== "recommendation_reply" || perguntas.has(destino.caminho)) return false
      perguntas.add(destino.caminho)
      return true
    }),
    ...lembretes("provider").slice(0, 1),
    ...lembretes("listing").slice(0, POR_TIPO),
    ...lembretes("moving_plan").slice(0, 1),
  ]
}

export function useAgora() {
  const escopo = escopoDaConta()
  return useQuery(
    queryOptions({
      queryKey: chaveDoAgora(escopo),
      queryFn: async ({ signal }) =>
        (await lerAvisos({ signal, filtro: "nao-lidas", limite: "50" })).avisos,
      retry: false,
      staleTime: 5_000,
    }),
  )
}

/** Abrir já é ter visto; o lembrete continua até a pessoa responder no destino. */
export async function verItemDoAgora(
  cliente: QueryClient,
  escopo: string,
  { tipo, grupo }: AvisoRecebido,
): Promise<void> {
  if (tipo === "reminder") return
  const atualizados = await marcarGrupoLido(grupo)
  await descontarDoSino(cliente, escopo, atualizados)
  await Promise.all([
    cliente.invalidateQueries({ queryKey: chaveDoAgora(escopo) }),
    cliente.invalidateQueries({ queryKey: chaveDosAvisos(escopo) }),
  ])
}

export function useVerItemDoAgora() {
  const cliente = useQueryClient()
  return (aviso: AvisoRecebido) => {
    /* sem rede, ele só continua não lido: a pessoa já está abrindo o destino */
    void verItemDoAgora(cliente, escopoDaConta(), aviso).catch(() => {})
  }
}
