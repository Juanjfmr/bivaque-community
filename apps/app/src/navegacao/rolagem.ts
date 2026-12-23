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

export function limparRolagens(): void {
  POSICOES.clear()
}
