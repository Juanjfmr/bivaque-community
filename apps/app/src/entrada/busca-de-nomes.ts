import { simplificar } from "./cidades-conhecidas"

/** Quantas letras separam dois textos. */
function distancia(a: string, b: string): number {
  let antes = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const agora = [i]
    for (let j = 1; j <= b.length; j++) {
      agora[j] = Math.min(
        (antes[j] ?? 0) + 1,
        (agora[j - 1] ?? 0) + 1,
        (antes[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
    antes = agora
  }
  return antes[b.length] ?? 0
}

/** "manaos" é Manaus: aceita uma letra trocada em nome curto e duas em nome longo. */
function parecido(termo: string, nome: string): boolean {
  if (termo.length < 4 || Math.abs(termo.length - nome.length) > 2) return false
  return distancia(termo, nome) <= (nome.length > 7 ? 2 : 1)
}

/**
 * Os itens com o texto no começo do nome, depois os que o têm no começo de outra
 * palavra. Sem nenhum, vale o nome parecido. `peso` desempata dentro de cada grupo.
 */
export function acharNomes<T>(
  texto: string,
  itens: readonly T[],
  nomeDe: (item: T) => string,
  limite = 6,
  peso: (item: T) => number = () => 0,
): readonly T[] {
  const termo = simplificar(texto)
  if (termo.length < 2) return []
  const notas = itens.flatMap((item) => {
    const nome = simplificar(nomeDe(item))
    if (nome === termo) return [{ item, nota: 4 }]
    if (nome.startsWith(termo)) return [{ item, nota: 2 }]
    return nome.includes(` ${termo}`) ? [{ item, nota: 0 }] : []
  })
  const achados =
    notas.length > 0
      ? notas
      : itens.flatMap((item) =>
          parecido(termo, simplificar(nomeDe(item))) ? [{ item, nota: 0 }] : [],
        )
  return achados
    .sort(
      (a, b) =>
        b.nota + peso(b.item) - (a.nota + peso(a.item)) ||
        nomeDe(a.item).localeCompare(nomeDe(b.item), "pt-BR"),
    )
    .slice(0, limite)
    .map(({ item }) => item)
}
