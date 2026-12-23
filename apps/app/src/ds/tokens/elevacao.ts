/* Três níveis de elevação: sombras cada vez mais largas. */
export const ELEVACAO = {
  1: { classe: "shadow-elevacao-1", uso: "Cartões e linhas apoiadas no fundo" },
  2: { classe: "shadow-elevacao-2", uso: "Botão Criar, avisos e balões" },
  3: { classe: "shadow-elevacao-3", uso: "Folhas, diálogos e o visor" },
} as const

export type NivelElevacao = keyof typeof ELEVACAO
