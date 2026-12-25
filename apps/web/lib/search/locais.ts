/** Mesma normalização de `search_text` na carga: minúsculas e sem acento. */
export function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
}

/** Cada palavra precisa aparecer: "pediatra chapada" acha o pediatra da Chapada. */
export function palavrasDoTermo(termo: string): string[] {
  return semAcento(termo)
    .split(/\s+/)
    .filter((palavra) => /[\p{L}\p{N}]/u.test(palavra))
    .slice(0, 6)
}
