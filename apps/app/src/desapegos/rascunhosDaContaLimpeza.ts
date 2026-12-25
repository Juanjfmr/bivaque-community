export function padrao(): Storage | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function chaveDe(escopo: string, id?: string): string {
  return `bivaque:desapego:${escopo}:${id ?? "novo"}`
}

/** Apaga todos os rascunhos do desapego do escopo (o novo e as edições). */
export function apagarRascunhosDoDesapego(
  escopo: string,
  armazenamento: Storage | null = padrao(),
): void {
  if (armazenamento === null) return
  const prefixo = chaveDe(escopo, "")
  try {
    const chaves: string[] = []
    for (let indice = 0; indice < armazenamento.length; indice += 1) {
      const chave = armazenamento.key(indice)
      if (chave?.startsWith(prefixo)) chaves.push(chave)
    }
    for (const chave of chaves) armazenamento.removeItem(chave)
  } catch {
    /* Aparelho sem armazenamento: não há rascunho a apagar. */
  }
}
