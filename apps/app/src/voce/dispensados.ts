import { chaveDe, padrao } from "@/src/desapegos/rascunhosDaConta"

/**
 * Convites a que a pessoa disse "Agora não", só neste aparelho e nesta conta.
 * Usam o prefixo dos rascunhos do desapego, que a saída da conta já apaga.
 */
export function foiDispensado(escopo: string, convite: string): boolean {
  try {
    return padrao()?.getItem(chaveDe(escopo, `convite-${convite}`)) === "1"
  } catch {
    return false
  }
}

export function dispensar(escopo: string, convite: string): void {
  try {
    padrao()?.setItem(chaveDe(escopo, `convite-${convite}`), "1")
  } catch {
    /* Aparelho sem espaço: o convite só volta na próxima visita. */
  }
}
