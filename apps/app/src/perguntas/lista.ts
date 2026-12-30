import type { ListaDePerguntas } from "@/lib/dados/perguntas"

/** Teto que a rota `/api/app/busca` devolve por categoria. */
export const LIMITE_DA_BUSCA = 20

/**
 * Junta as páginas da lista de perguntas sem repetir item. Página de outra
 * cidade não é somada: só vale a primeira.
 */
export function juntarPerguntas(paginas: readonly ListaDePerguntas[]): ListaDePerguntas | null {
  const primeira = paginas[0]
  if (primeira === undefined) return null
  const compativeis: ListaDePerguntas[] = [primeira]
  for (const pagina of paginas.slice(1)) {
    if (pagina.cidade !== primeira.cidade) break
    compativeis.push(pagina)
  }
  const vistas = new Set<string>()
  const perguntas: ListaDePerguntas["perguntas"][number][] = []
  for (const pagina of compativeis) {
    for (const pergunta of pagina.perguntas) {
      if (vistas.has(pergunta.id)) continue
      vistas.add(pergunta.id)
      perguntas.push(pergunta)
    }
  }
  const ultima = compativeis[compativeis.length - 1] ?? primeira
  const todas = compativeis.length === paginas.length
  return {
    perguntas,
    proximo: todas ? ultima.proximo : primeira.proximo,
    cidade: primeira.cidade,
    resolvidas: primeira.resolvidas,
  }
}

type Pergunta = ListaDePerguntas["perguntas"][number]

/**
 * As perguntas da própria pessoa antes das outras. `proprias` traz também as
 * que ainda não apareceram nas páginas carregadas; `null` mantém a ordem.
 */
export function comAsMinhasPrimeiro(
  perguntas: readonly Pergunta[],
  proprias: readonly ListaDePerguntas[] | null,
): readonly Pergunta[] {
  if (proprias === null) return perguntas
  const minhas = juntarPerguntas(proprias)?.perguntas ?? []
  const jaVieram = new Set(minhas.map((pergunta) => pergunta.id))
  const outras = perguntas.filter((pergunta) => !jaVieram.has(pergunta.id))
  return [
    ...minhas,
    ...outras.filter((pergunta) => pergunta.propria),
    ...outras.filter((pergunta) => !pergunta.propria),
  ]
}
