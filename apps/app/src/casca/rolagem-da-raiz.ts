/**
 * A posição de rolagem das telas raiz (Início, Comunidade e Mercado) guardada na
 * sessão por lista (V1-001). A chave identifica a lista, e não só a raiz: Desapegos
 * e Imóveis, e cada filtro, têm cada um a sua posição. A entrada do histórico
 * continua sendo a fonte quando traz uma posição (Voltar e Avançar).
 *
 * Puro: recebe o armazenamento por parâmetro, para ser testado sem navegador.
 */

export const RAIZES_COM_ROLAGEM_GUARDADA = ["inicio", "comunidade", "mercado"] as const

export type RaizComRolagemGuardada = (typeof RAIZES_COM_ROLAGEM_GUARDADA)[number]

export const PREFIXO_DA_ROLAGEM_DA_RAIZ = "bivaque:rolagem:"

/** Armazenamento mínimo que a rolagem usa; `sessionStorage` satisfaz. */
export type ArmazemDaRolagem = Pick<Storage, "getItem" | "setItem">

/**
 * A chave de uma lista: `bivaque:rolagem:<cidade>:<raiz>:<lista>`. A cidade segue a
 * normalização de `lib/rascunhos-*`. Sem cidade conhecida não há chave (nenhuma
 * posição é guardada nem lida: não se inventa a cidade).
 */
export function chaveDaRolagemDaRaiz(
  cidade: string,
  raiz: RaizComRolagemGuardada,
  lista: string,
): string | null {
  const normalizada = cidade.trim().toLocaleLowerCase("pt-BR")
  if (normalizada === "") return null
  return `${PREFIXO_DA_ROLAGEM_DA_RAIZ}${normalizada}:${raiz}:${lista}`
}

/**
 * Guarda a posição da lista. Um valor que não é posição real (negativo, NaN,
 * infinito) não sobrescreve o que já estava guardado. Armazenamento cheio ou
 * bloqueado não quebra a tela: a rolagem só deixa de ser lembrada.
 */
export function guardarRolagemDaRaiz(
  armazem: ArmazemDaRolagem | undefined,
  chave: string | null,
  posicao: number,
): void {
  if (armazem === undefined || chave === null) return
  if (!Number.isFinite(posicao) || posicao < 0) return
  try {
    armazem.setItem(chave, String(Math.round(posicao)))
  } catch {
    // Sem armazenamento disponível: a posição não é lembrada nesta sessão.
  }
}

/** A posição guardada da lista, ou 0 quando não há nada válido. */
export function lerRolagemDaRaiz(
  armazem: ArmazemDaRolagem | undefined,
  chave: string | null,
): number {
  if (armazem === undefined || chave === null) return 0
  try {
    const bruto = armazem.getItem(chave)
    if (bruto === null || bruto.trim() === "") return 0
    const valor = Number(bruto)
    return Number.isFinite(valor) && valor >= 0 ? valor : 0
  } catch {
    return 0
  }
}

/**
 * Qual posição restaurar ao entrar: a da entrada do histórico quando ela traz
 * uma. A guardada da sessão só entra quando a entrada é nova (quem chama passa 0
 * para uma entrada revisitada), então uma revisita no topo fica no topo.
 */
export function posicaoAoEntrar(daEntrada: number, guardada: number): number {
  return daEntrada > 0 ? daEntrada : guardada
}

/**
 * Registra a entrada como vista nesta página e diz se ela é nova. Uma entrada
 * revisitada (Voltar, Avançar) já foi vista e não recebe a posição da sessão.
 */
export function primeiraVisitaDaEntrada(vistas: Set<string>, chave: string): boolean {
  if (vistas.has(chave)) return false
  vistas.add(chave)
  return true
}
