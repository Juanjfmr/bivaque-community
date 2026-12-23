/* Escala tipográfica nomeada. Espelha os tokens `--text-*` de src/ds/ds.css. */

export type NivelTipo = {
  rem: number
  linhaRem: number
  peso: number
  espacamento: string
  numerico?: boolean
}

export const TIPO = {
  display: { rem: 2.25, linhaRem: 2.5, peso: 800, espacamento: "-0.02em" },
  "titulo-1": { rem: 1.75, linhaRem: 2.125, peso: 700, espacamento: "-0.015em" },
  "titulo-2": { rem: 1.5, linhaRem: 1.875, peso: 600, espacamento: "0" },
  "titulo-3": { rem: 1.25, linhaRem: 1.75, peso: 600, espacamento: "0" },
  subtitulo: { rem: 1.125, linhaRem: 1.5, peso: 600, espacamento: "0" },
  "corpo-g": { rem: 1.0625, linhaRem: 1.5, peso: 400, espacamento: "0" },
  corpo: { rem: 1, linhaRem: 1.5, peso: 400, espacamento: "0" },
  "corpo-p": { rem: 0.875, linhaRem: 1.25, peso: 400, espacamento: "0" },
  rotulo: { rem: 0.8125, linhaRem: 1.125, peso: 600, espacamento: "0" },
  legenda: { rem: 0.75, linhaRem: 1, peso: 500, espacamento: "0" },
  numero: { rem: 1.5, linhaRem: 1.875, peso: 700, espacamento: "-0.01em", numerico: true },
} as const satisfies Record<string, NivelTipo>

export type NomeTipo = keyof typeof TIPO
