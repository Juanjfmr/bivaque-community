/**
 * Rascunhos da Ajuda sem conta: vivem só em memória enquanto o app está
 * aberto, separados pelo escopo sorteado. Também guarda a limpeza das chaves
 * `bivaque:ajuda:*` órfãs do aparelho, sem importar telas nem textos.
 */
const PREFIXO = "bivaque:ajuda:"
const memoria = new Map<string, string>()

export const armazenamentoEmMemoria: Storage = {
  get length() {
    return memoria.size
  },
  clear: () => memoria.clear(),
  getItem: (chave) => memoria.get(chave) ?? null,
  key: (indice) => [...memoria.keys()][indice] ?? null,
  removeItem: (chave) => {
    memoria.delete(chave)
  },
  setItem: (chave, valor) => {
    memoria.set(chave, valor)
  },
}

export function limparMemoriaDeAjuda(): void {
  memoria.clear()
}

function padrao(): Storage | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/**
 * Remove chaves `bivaque:ajuda:*` que não são da conta atual (ou todas, quando
 * não há conta): sobras de escopos sem conta sorteados em versões anteriores.
 */
export function limparRascunhosDeAjudaOrfaos(
  escopoAtual: string | null,
  armazenamento: Storage | null = padrao(),
): void {
  if (armazenamento === null) return
  const daConta = escopoAtual === null ? null : `${PREFIXO}${escopoAtual}`
  try {
    for (let indice = armazenamento.length - 1; indice >= 0; indice -= 1) {
      const chave = armazenamento.key(indice)
      if (chave === null || !chave.startsWith(PREFIXO) || chave === daConta) continue
      armazenamento.removeItem(chave)
    }
  } catch {
    /* Aparelho sem armazenamento: não há chave órfã a remover. */
  }
}
