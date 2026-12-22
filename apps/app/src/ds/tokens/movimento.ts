// Movimento: só transform e opacity, abaixo de 300 ms, saída mais rápida que a
// entrada. Os mesmos valores existem em CSS (--bv-dur-*, --bv-ease-*).

export const CURVA = {
  saida: [0.23, 1, 0.32, 1],
  mover: [0.77, 0, 0.175, 1],
  folha: [0.32, 0.72, 0, 1],
} as const

/** transições para o `motion` (segundos) */
export const MOVIMENTO = {
  toque: { duration: 0.14, ease: CURVA.saida },
  entrada: { duration: 0.24, ease: CURVA.saida },
  sumir: { duration: 0.16, ease: CURVA.saida },
  mover: { duration: 0.22, ease: CURVA.mover },
} as const

/** Escalonamento de listas: 30 ms entre itens, no máximo 8 itens animados. */
export const ESCALONAMENTO = { intervalo: 0.03, maxItens: 8 } as const

export function escalonar(indice: number, reduz = false) {
  if (reduz) return { delay: 0 }
  return { delay: Math.min(indice, ESCALONAMENTO.maxItens - 1) * ESCALONAMENTO.intervalo }
}
