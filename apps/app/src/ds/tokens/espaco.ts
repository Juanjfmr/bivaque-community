/* Escala de espaço de padding, margin e gap (1 unidade = 0.25rem). Regra no README de
   packages/tokens. */
export const ESPACO = {
  0: 0,
  0.5: 2,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const

export type NomeEspaco = keyof typeof ESPACO

/* Margem lateral padrão das telas e das folhas */
export const MARGEM_TELA_PX = 16
export const MARGEM_FOLHA_PX = 24
