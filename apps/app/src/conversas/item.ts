import { useQuery } from "@tanstack/react-query"
import { buscarEncontro } from "@/lib/dados/eventos"
import { buscarGrupo } from "@/lib/dados/grupos"
import { buscarAnuncio } from "@/lib/dados/mercado"
import { buscarNegocio } from "@/lib/dados/negocios"
import { buscarPergunta } from "@/lib/dados/perguntas"
import { moeda } from "@/lib/formato"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { escopoDaConta } from "@/src/sessao/cache"

/**
 * O assunto de que a conversa trata: o anúncio, o negócio, a pergunta da
 * comunidade, o grupo em comum ou o encontro da pergunta, lidos pelas leituras
 * que já existem em `lib/dados` a partir do `contextoId` da caixa. Quando o tipo não tem leitura, ou ela falha
 * (item apagado, sem permissão, sem conexão), a conversa cai no rótulo do tipo
 * (`contexto.ts`) e continua sem link.
 */
export type ItemDaConversa = Readonly<{
  titulo: string
  foto: string | null
  /** Preço já escrito em reais, só para anúncio com preço. */
  preco: string | null
}>

const TIPOS_COM_ITEM: ReadonlySet<string> = new Set([
  "listing",
  "provider",
  "shared_group",
  "event_question",
  "recommendation_thread",
])

export function temItem(tipo: string, contextoId: string): boolean {
  return TIPOS_COM_ITEM.has(tipo) && contextoId !== ""
}

export async function lerItemDaConversa(
  tipo: string,
  contextoId: string,
  signal?: AbortSignal,
): Promise<ItemDaConversa | null> {
  if (!temItem(tipo, contextoId)) return null
  const opcoes = signal ? { signal } : {}
  if (tipo === "listing") {
    const anuncio = await buscarAnuncio(contextoId, opcoes)
    return {
      titulo: anuncio.titulo,
      foto: anuncio.fotos[0] ?? anuncio.foto,
      preco: anuncio.precoCents === null ? null : moeda(anuncio.precoCents / 100),
    }
  }
  if (tipo === "provider") {
    const negocio = await buscarNegocio(contextoId, opcoes)
    return { titulo: negocio.nome, foto: negocio.foto, preco: null }
  }
  if (tipo === "event_question") {
    const encontro = await buscarEncontro(contextoId, opcoes)
    return { titulo: encontro.titulo, foto: null, preco: null }
  }
  if (tipo === "recommendation_thread") {
    const detalhe = await buscarPergunta(contextoId, opcoes)
    return { titulo: detalhe.pergunta.titulo, foto: null, preco: null }
  }
  const detalhe = await buscarGrupo(contextoId, opcoes)
  return { titulo: detalhe.grupo.nome, foto: null, preco: null }
}

/**
 * O link do assunto só existe quando a tela dele é do app novo. Grupo e
 * encontro ainda não têm rota registrada: o assunto aparece só como texto.
 * Anúncio, negócio e pergunta levam às telas que já existem.
 */
export function caminhoDoItem(tipo: string, contextoId: string): string | null {
  if (contextoId === "") return null
  if (tipo === "listing") return caminhoComParametros("anuncio", { id: contextoId })
  if (tipo === "provider") return caminhoComParametros("negocio", { id: contextoId })
  if (tipo === "recommendation_thread") {
    return caminhoComParametros("pergunta", { id: contextoId })
  }
  return null
}

/** A leitura do assunto, uma vez por conta e conversa. */
export function useItemDaConversa(tipo: string, contextoId: string): ItemDaConversa | null {
  const escopo = escopoDaConta()
  const consulta = useQuery({
    queryKey: ["item-da-conversa", escopo, tipo, contextoId],
    queryFn: ({ signal }) => lerItemDaConversa(tipo, contextoId, signal),
    enabled: temItem(tipo, contextoId),
    retry: false,
    staleTime: 60_000,
  })
  return consulta.data ?? null
}
