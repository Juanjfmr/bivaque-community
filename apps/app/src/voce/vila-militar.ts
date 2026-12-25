/** A vila militar que a entrada oferece em Manaus; não está no catálogo de bairros do IBGE. */
export const VILA_DE_MANAUS = "Vila Ajuricaba"

/**
 * O bairro que pode ir pronto para um texto que outras famílias leem. Vila militar
 * fica de fora: morar nela diz o vínculo da pessoa, e só ela escreve isso.
 */
export function bairroParaPublicar(bairro: string | null): string | null {
  return bairro !== null && (bairro === VILA_DE_MANAUS || /\bvila militar\b/i.test(bairro))
    ? null
    : bairro
}
