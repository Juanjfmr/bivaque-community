/**
 * As categorias do relato privado sobre um negócio (V1-005). A lista é a do CHECK
 * `reports_category_valor` e a do app (`apps/app/lib/dados/negocios.ts`); um teste confere as duas.
 * Só `seguranca` oculta o negócio da listagem e da busca até a decisão do operador.
 */
export const CATEGORIAS_DO_RELATO = [
  { valor: "seguranca", rotulo: "Segurança" },
  { valor: "conduta", rotulo: "Conduta" },
  { valor: "assedio", rotulo: "Assédio" },
  { valor: "cobranca", rotulo: "Cobrança" },
  { valor: "outro", rotulo: "Outro" },
] as const

export type CategoriaDoRelato = (typeof CATEGORIAS_DO_RELATO)[number]["valor"]

export function rotuloDaCategoria(valor: unknown): string | null {
  return CATEGORIAS_DO_RELATO.find((categoria) => categoria.valor === valor)?.rotulo ?? null
}

export const EXPLICACAO_DO_RELATO_MAX = 500
