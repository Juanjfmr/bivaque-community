// Toda cor é semântica; os valores vivem em packages/tokens.

/** nome no Design System -> variável CSS */
export const CORES = {
  fundo: "--bv-fundo",
  superficie: "--bv-superficie",
  superficieElevada: "--bv-superficie-elevada",
  contorno: "--bv-contorno",
  linha: "--bv-linha",
  texto: "--bv-texto",
  textoSuave: "--bv-texto-suave",
  primaria: "--bv-primaria",
  sobrePrimaria: "--bv-sobre-primaria",
  secundaria: "--bv-secundaria",
  secundariaTexto: "--bv-sobre-secundaria",
  ceu: "--bv-ceu",
  sobreCeu: "--bv-sobre-ceu",
  noite: "--bv-noite",
  sobreNoite: "--bv-sobre-noite",
  sucesso: "--bv-sucesso",
  aviso: "--bv-aviso",
  perigo: "--bv-perigo",
  foco: "--bv-foco",
  sobreposicao: "--bv-veu",
  barra: "--bv-barra",
} as const

export type NomeCor = keyof typeof CORES
