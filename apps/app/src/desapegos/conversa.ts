/**
 * A caixa e a conversa existem no app (`/conversas` e `/conversa/$id`): o
 * detalhe do anúncio mostra "Tenho interesse" para quem não é o dono e, depois
 * de abrir a conversa, leva a pessoa direto para ela — quem escreve a primeira
 * mensagem é a pessoa, nunca a tela.
 */
export const conversasDisponiveis = true

export function mostraInteresse(
  meu: boolean,
  disponiveis: boolean = conversasDisponiveis,
): boolean {
  return !meu && disponiveis
}
