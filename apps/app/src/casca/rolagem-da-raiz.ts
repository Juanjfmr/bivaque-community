/**
 * A posição de rolagem das telas raiz (Início, Comunidade e Mercado) guardada por
 * rota na sessão (V1-001). A entrada do histórico continua sendo a fonte quando
 * traz uma posição (Voltar e Avançar). O sessionStorage cobre a volta a uma raiz
 * que chega numa entrada nova (a aba) e a recarga da página no mesmo separador.
 *
 * Puro: recebe o armazenamento por parâmetro, para ser testado sem navegador.
 */

export const RAIZES_COM_ROLAGEM_GUARDADA = ["inicio", "comunidade", "mercado"] as const

export type RaizComRolagemGuardada = (typeof RAIZES_COM_ROLAGEM_GUARDADA)[number]

export const PREFIXO_DA_ROLAGEM_DA_RAIZ = "bivaque:rolagem:"

/** Armazenamento mínimo que a rolagem usa; `sessionStorage` satisfaz. */
export type ArmazemDaRolagem = Pick<Storage, "getItem" | "setItem">

export function chaveDaRolagemDaRaiz(raiz: RaizComRolagemGuardada): string {
  return `${PREFIXO_DA_ROLAGEM_DA_RAIZ}${raiz}`
}

/**
 * Guarda a posição da raiz. Um valor que não é posição real (negativo, NaN,
 * infinito) não sobrescreve o que já estava guardado. Armazenamento cheio ou
 * bloqueado não quebra a tela: a rolagem só deixa de ser lembrada.
 */
export function guardarRolagemDaRaiz(
  armazem: ArmazemDaRolagem | undefined,
  raiz: RaizComRolagemGuardada,
  posicao: number,
): void {
  if (armazem === undefined) return
  if (!Number.isFinite(posicao) || posicao < 0) return
  try {
    armazem.setItem(chaveDaRolagemDaRaiz(raiz), String(Math.round(posicao)))
  } catch {
    // Sem armazenamento disponível: a posição não é lembrada nesta sessão.
  }
}

/** A posição guardada da raiz, ou 0 quando não há nada válido. */
export function lerRolagemDaRaiz(
  armazem: ArmazemDaRolagem | undefined,
  raiz: RaizComRolagemGuardada,
): number {
  if (armazem === undefined) return 0
  try {
    const bruto = armazem.getItem(chaveDaRolagemDaRaiz(raiz))
    if (bruto === null || bruto.trim() === "") return 0
    const valor = Number(bruto)
    return Number.isFinite(valor) && valor >= 0 ? valor : 0
  } catch {
    return 0
  }
}

/**
 * Qual posição restaurar ao entrar: a da entrada do histórico quando ela traz
 * uma (Voltar/Avançar, o caso que já funcionava); senão a guardada da raiz.
 */
export function posicaoAoEntrar(daEntrada: number, guardada: number): number {
  return daEntrada > 0 ? daEntrada : guardada
}

/** Só as raízes listadas guardam posição; as demais telas seguem como estavam. */
export function ehRaizComRolagemGuardada(nome: string): nome is RaizComRolagemGuardada {
  return (RAIZES_COM_ROLAGEM_GUARDADA as readonly string[]).includes(nome)
}
