import { z } from "zod"

/**
 * O assunto que a conversa mostra no topo, agora na própria resposta do
 * detalhe da conversa. Vem lido pela sessão sob RLS; `null` quando o item não
 * está visível para quem abre (apagado, oculto, bloqueado ou fora do alcance).
 * Só o que a tela precisa: título, foto (URL assinada) e preço em centavos.
 */
export const AssuntoDaConversaSchema = z
  .strictObject({
    titulo: z.string().trim().min(1),
    foto: z.string().min(1).nullable(),
    precoCents: z.number().int().nonnegative().nullable(),
  })
  .readonly()

export type AssuntoDaConversa = z.infer<typeof AssuntoDaConversaSchema>
