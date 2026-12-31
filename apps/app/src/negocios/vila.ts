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
