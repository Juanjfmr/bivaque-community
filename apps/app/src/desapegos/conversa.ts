/**
 * A tela de conversas ainda não existe: enquanto for falsa, o detalhe não
 * mostra o botão de interesse nem promete contato. Para religar, basta virar
 * `true` — o fluxo de interesse já está pronto em `Anuncio.tsx`.
 */
export const conversasDisponiveis = false

export function mostraInteresse(
  meu: boolean,
  disponiveis: boolean = conversasDisponiveis,
): boolean {
  return !meu && disponiveis
}
