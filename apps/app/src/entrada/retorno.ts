import { retornoAceito } from "@bivaque/contracts/retorno"

/** Endereços internos aceitos como retorno depois da entrada (F01 R7). */
export function retornoValido(valor: string | null): string | null {
  return retornoAceito(valor)
}
