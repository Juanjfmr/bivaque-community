/**
 * Rótulos dos assuntos do chamado de ajuda.
 *
 * Ordem do formulário do protótipo (`screens/falar.tsx`) primeiro; depois os
 * dois assuntos antigos, que só aparecem em chamados já gravados.
 */
export const ROTULOS_DE_ASSUNTO_DE_AJUDA = [
  ["entrar", "Não consigo entrar"],
  ["defeito", "Algo não funciona"],
  ["seguranca", "Golpe ou abuso"],
  ["conta", "Minha conta e meus dados"],
  ["outro", "Dúvida ou sugestão"],
  ["comunidade", "Comunidade"],
  ["anuncios", "Anúncios"],
] as const

export function rotuloDoAssuntoDeAjuda(assunto: string): string {
  return ROTULOS_DE_ASSUNTO_DE_AJUDA.find(([valor]) => valor === assunto)?.[1] ?? "Outro"
}
