/**
 * F07 — estado de envio por chave (conta + tela + parte). Mora fora do
 * componente para que a instância remontada durante um envio enxergue o
 * "enviando"; a trava de escrita em si é a de `criarGuardaDeEnvio`.
 */
const emCurso = new Set<string>()
const ouvintes = new Map<string, Set<() => void>>()

function avisar(chave: string): void {
  for (const ouvinte of ouvintes.get(chave) ?? []) ouvinte()
}

export function enviandoNaChave(chave: string): boolean {
  return emCurso.has(chave)
}

export function acompanharEnvio(chave: string, aoMudar: () => void): () => void {
  const lista = ouvintes.get(chave) ?? new Set<() => void>()
  lista.add(aoMudar)
  ouvintes.set(chave, lista)
  return () => {
    lista.delete(aoMudar)
    if (lista.size === 0) ouvintes.delete(chave)
  }
}

export function marcarEnvio(chave: string, ativo: boolean): void {
  if (ativo) emCurso.add(chave)
  else emCurso.delete(chave)
  avisar(chave)
}
