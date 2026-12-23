const CHAVE = "bivaque:buscas-recentes"

function padrao(): Storage | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function chaveDe(escopo: string): string {
  return escopo === "" ? CHAVE : `${CHAVE}:${escopo}`
}

/** Apaga todos os recentes da conta neste aparelho (também usado na saída de conta). */
export function limparRecentes(armazenamento: Storage | null = padrao(), escopo = ""): void {
  if (armazenamento === null) return
  try {
    armazenamento.removeItem(chaveDe(escopo))
  } catch {
    // Sem armazenamento não há o que limpar.
  }
}
