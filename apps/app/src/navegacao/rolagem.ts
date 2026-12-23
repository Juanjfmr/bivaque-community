const POSICOES = new Map<string, number>()

/** A rolagem de cada aba fica na memória do app, por caminho. */
export function guardarRolagem(caminho: string, topo: number): void {
  if (topo <= 0) POSICOES.delete(caminho)
  else POSICOES.set(caminho, topo)
}

export function lerRolagem(caminho: string): number {
  return POSICOES.get(caminho) ?? 0
}

/** Posição de rolagem que o conteúdo atual comporta (nunca negativa). */
export function rolagemQueCabe(
  alvo: number,
  alturaDoConteudo: number,
  alturaVisivel: number,
): number {
  return Math.min(Math.max(0, alvo), Math.max(0, alturaDoConteudo - alturaVisivel))
}

export type MedidaDaRolagem = Readonly<{
  topo: number
  alvo: number | null
  restaurando: boolean
}>

/**
 * Depois de medir o conteúdo: o alvo salvo só é solto quando o conteúdo já o
 * comporta (ou é zero). Enquanto o conteúdo ainda é um esqueleto, o alvo fica
 * guardado para a próxima medição.
 */
export function aposMedirRolagem(
  alvo: number,
  alturaDoConteudo: number,
  alturaVisivel: number,
): MedidaDaRolagem {
  const topo = rolagemQueCabe(alvo, alturaDoConteudo, alturaVisivel)
  const alcancado = alvo <= 0 || alturaDoConteudo - alturaVisivel >= alvo
  return alcancado ? { topo, alvo: null, restaurando: false } : { topo, alvo, restaurando: true }
}

const TECLAS_QUE_ROLAAM: ReadonlySet<string> = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
])

/** Roda, toque ou tecla de rolagem: a pessoa assumiu o controle e o alvo salvo sai. */
export function gestoInterrompeRolagem(gesto: "roda" | "toque" | "tecla", tecla?: string): boolean {
  if (gesto === "tecla") return tecla !== undefined && TECLAS_QUE_ROLAAM.has(tecla)
  return true
}

export function limparRolagens(): void {
  POSICOES.clear()
}
