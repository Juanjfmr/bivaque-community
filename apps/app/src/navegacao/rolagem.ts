const POSICOES = new Map<string, number>()
/** `/app/` e `/app/inicio` são a mesma tela Explorar e dividem a posição guardada. */
export function chaveDeRolagem(caminho: string): string {
  return caminho === "/inicio" ? "/" : caminho
}

/** A rolagem de cada aba fica na memória do app, por caminho canônico. */
export function guardarRolagem(caminho: string, topo: number): void {
  const chave = chaveDeRolagem(caminho)
  if (topo <= 0) POSICOES.delete(chave)
  else POSICOES.set(chave, topo)
}

export function lerRolagem(caminho: string): number {
  return POSICOES.get(chaveDeRolagem(caminho)) ?? 0
}

/** Em colunas a página não tem rolagem própria: o zero da main não sobrescreve o que estava guardado. */
export function guardarRolagemDaPagina(caminho: string, topo: number, emColunas: boolean): void {
  if (emColunas) return
  guardarRolagem(caminho, topo)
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
 * Depois de medir o conteúdo: enquanto a tela ainda carrega, o alvo salvo fica
 * guardado para a próxima medição; quando o carregamento termina, a restauração
 * acaba na altura disponível, mesmo que o conteúdo seja mais curto.
 */
export function aposMedirRolagem(
  alvo: number,
  alturaDoConteudo: number,
  alturaVisivel: number,
  carregando: boolean,
): MedidaDaRolagem {
  const topo = rolagemQueCabe(alvo, alturaDoConteudo, alturaVisivel)
  const alcancado = alvo <= 0 || alturaDoConteudo - alturaVisivel >= alvo
  return alcancado || !carregando
    ? { topo, alvo: null, restaurando: false }
    : { topo, alvo, restaurando: true }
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

/** Roda, toque, barra de rolagem ou tecla: a pessoa assumiu o controle e o alvo salvo sai. */
export function gestoInterrompeRolagem(
  gesto: "roda" | "toque" | "tecla" | "ponteiro",
  tecla?: string,
): boolean {
  if (gesto === "tecla") return tecla !== undefined && TECLAS_QUE_ROLAAM.has(tecla)
  return true
}

export function limparRolagens(): void {
  POSICOES.clear()
}
