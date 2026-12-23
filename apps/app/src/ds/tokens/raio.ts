/* Raios de canto, derivados de --bv-raio. */
export const RAIO_CLASSES = {
  pequeno: "rounded-pequeno",
  medio: "rounded-medio",
  grande: "rounded-grande",
  pilula: "rounded-pilula",
  folha: "rounded-folha",
} as const

export type NomeRaio = keyof typeof RAIO_CLASSES
