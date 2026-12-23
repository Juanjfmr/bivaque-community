/** Alvo de toque mínimo, estado pressionado e retorno tátil. */
export const TOQUE = {
  alvoMinimoPx: 48,
  escalaPressionado: 0.97,
  vibracao: { leve: 6, salvar: 10, ponto: 12, carimbo: 18 },
} as const

/** Vibração curta; o navegador pode bloquear — nunca quebra. */
export function vibrar(ms: number = TOQUE.vibracao.leve) {
  try {
    if (window.top !== window.self) return
    navigator.vibrate?.(ms)
  } catch {
    /* sem vibração */
  }
}

/** Resistência no limite: quanto mais longe, menos o elemento acompanha o dedo. */
export function borracha(passou: number, dimensao: number, c = 0.55) {
  return (passou * dimensao * c) / (dimensao + c * Math.abs(passou))
}
