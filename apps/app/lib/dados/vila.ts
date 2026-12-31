/** O negócio é de quem mora na vila, ou só entrega nela. */
export type VinculoComAVila = "mora" | "entrega"

/**
 * O campo `vila` só vem para quem tem a vila como bairro no perfil (decisão 0005). Valor
 * desconhecido é ausência: o selo só não aparece.
 */
export function vilaDe(valor: unknown): { vila?: VinculoComAVila } {
  return valor === "mora" || valor === "entrega" ? { vila: valor } : {}
}
