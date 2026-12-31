import type { VinculoComAVila } from "@/lib/dados/vila"

/** O selo dos cartões, só na resposta de quem mora na vila (decisão 0005). */
export function notaDaVila(vila: VinculoComAVila | undefined) {
  return vila === undefined
    ? undefined
    : {
        icone: "holiday_village" as const,
        texto: vila === "mora" ? "Na vila" : "Entrega na vila",
      }
}

/** Os da vila vêm primeiro e, entre iguais, os já indicados. Sem marca na resposta, nada muda. */
export function daVilaPrimeiro<T extends { vila?: VinculoComAVila; indicacoes: number }>(
  negocios: readonly T[],
): readonly T[] {
  if (!negocios.some(({ vila }) => vila !== undefined)) return negocios
  const nota = ({ vila, indicacoes }: T) => (vila === undefined ? 0 : 2) + (indicacoes > 0 ? 1 : 0)
  return [...negocios].sort((a, b) => nota(b) - nota(a))
}
