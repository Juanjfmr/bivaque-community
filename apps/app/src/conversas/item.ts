import type { AssuntoDaConversa } from "@bivaque/contracts/conversas"
import { moeda } from "@/lib/formato"
import { caminhoComParametros } from "@/lib/navegacao/rotas"

/**
 * O assunto de que a conversa trata, já lido pelo servidor na própria resposta
 * do detalhe da conversa (título, foto e preço vêm sob a RLS de quem abre).
 * Quando o item está apagado, sem permissão ou fora do alcance, o servidor
 * devolve `null` e a tela cai no rótulo do tipo (`contexto.ts`), sem link.
 */
export type ItemDaConversa = Readonly<{
  titulo: string
  foto: string | null
  /** Preço já escrito em reais, só para anúncio com preço. */
  preco: string | null
}>

export function itemDoAssunto(assunto: AssuntoDaConversa | null): ItemDaConversa | null {
  if (assunto === null) return null
  return {
    titulo: assunto.titulo,
    foto: assunto.foto,
    preco: assunto.precoCents === null ? null : moeda(assunto.precoCents / 100),
  }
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
