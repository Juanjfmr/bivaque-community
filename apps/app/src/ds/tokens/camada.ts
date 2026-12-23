/** Ordem das camadas (z-index). */
export const CAMADA = {
  base: 0,
  topoFixo: 10,
  barraNavegacao: 20,
  fab: 40,
  folha: 50,
  dialogo: 60,
  aviso: 70,
  visor: 80,
} as const

export type NomeCamada = keyof typeof CAMADA
