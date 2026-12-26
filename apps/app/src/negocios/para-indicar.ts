import type { ResumoDoNegocio } from "@/lib/dados/negocios"

/** O servidor aceita dez indicações por dia; a pilha não oferece mais que isso. */
export const MAXIMO_NA_PILHA = 10

/**
 * Quem a família pode já ter usado: os salvos primeiro, depois os com foto e o resto. Fora
 * quem a pessoa já indicou. A ordem não olha dinheiro nem número de indicações.
 */
export function candidatosParaIndicar(
  negocios: readonly ResumoDoNegocio[],
  jaIndicados: ReadonlySet<string>,
): readonly ResumoDoNegocio[] {
  const peso = (negocio: ResumoDoNegocio) =>
    negocio.salvo === true ? 0 : negocio.foto !== undefined ? 1 : 2
  return negocios
    .filter((negocio) => !jaIndicados.has(negocio.id))
    .sort((a, b) => peso(a) - peso(b))
}
