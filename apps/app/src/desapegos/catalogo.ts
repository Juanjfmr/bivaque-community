/** Chaves e rótulos dos desapegos: as mesmas listas fechadas do servidor. */

export type CategoriaDeDesapego =
  | "casa_moveis"
  | "eletronicos"
  | "esporte"
  | "infantil"
  | "veiculos"
  | "outros"

export type CondicaoDeDesapego = "new" | "like_new" | "used" | "needs_repair"

/** Só o meio aceito: o app não guarda chave Pix nem participa do pagamento. */
export type PagamentoDeDesapego = "pix_or_cash" | "pix" | "pix_cash_or_card"

export type OrdemDosDesapegos = "recent" | "price_asc" | "price_desc"

export const CATEGORIAS_DOS_DESAPEGOS: readonly Readonly<{
  valor: CategoriaDeDesapego
  rotulo: string
}>[] = [
  { valor: "casa_moveis", rotulo: "Casa e móveis" },
  { valor: "eletronicos", rotulo: "Eletrônicos" },
  { valor: "esporte", rotulo: "Esporte" },
  { valor: "infantil", rotulo: "Infantil" },
  { valor: "veiculos", rotulo: "Veículos" },
  { valor: "outros", rotulo: "Outros" },
]

export const CONDICOES_DOS_DESAPEGOS: readonly Readonly<{
  valor: CondicaoDeDesapego
  rotulo: string
}>[] = [
  { valor: "new", rotulo: "Novo" },
  { valor: "like_new", rotulo: "Como novo" },
  { valor: "used", rotulo: "Usado, bom estado" },
  { valor: "needs_repair", rotulo: "Precisa de reparo" },
]

export const PAGAMENTOS_DOS_DESAPEGOS: readonly Readonly<{
  valor: PagamentoDeDesapego
  rotulo: string
}>[] = [
  { valor: "pix_or_cash", rotulo: "Pix ou dinheiro" },
  { valor: "pix", rotulo: "Só Pix" },
  { valor: "pix_cash_or_card", rotulo: "Pix, dinheiro ou cartão" },
]

export const ORDENS_DOS_DESAPEGOS: readonly Readonly<{
  valor: OrdemDosDesapegos
  rotulo: string
}>[] = [
  { valor: "recent", rotulo: "Mais novos" },
  { valor: "price_asc", rotulo: "Menor preço" },
  { valor: "price_desc", rotulo: "Maior preço" },
]

export function ehCategoriaDeDesapego(valor: unknown): valor is CategoriaDeDesapego {
  return (
    typeof valor === "string" &&
    CATEGORIAS_DOS_DESAPEGOS.some((categoria) => categoria.valor === valor)
  )
}

export function ehCondicaoDeDesapego(valor: unknown): valor is CondicaoDeDesapego {
  return (
    typeof valor === "string" &&
    CONDICOES_DOS_DESAPEGOS.some((condicao) => condicao.valor === valor)
  )
}

export function ehOrdemDosDesapegos(valor: unknown): valor is OrdemDosDesapegos {
  return typeof valor === "string" && ORDENS_DOS_DESAPEGOS.some((ordem) => ordem.valor === valor)
}

export function rotuloDaCategoria(valor: string | null | undefined): string | null {
  if (valor === null || valor === undefined) return null
  return CATEGORIAS_DOS_DESAPEGOS.find((categoria) => categoria.valor === valor)?.rotulo ?? null
}

export function rotuloDaCondicao(valor: string | null | undefined): string | null {
  if (valor === null || valor === undefined) return null
  return CONDICOES_DOS_DESAPEGOS.find((condicao) => condicao.valor === valor)?.rotulo ?? null
}

export function ehPagamentoDeDesapego(valor: unknown): valor is PagamentoDeDesapego {
  return PAGAMENTOS_DOS_DESAPEGOS.some((pagamento) => pagamento.valor === valor)
}

/** Doação não tem pagamento; anúncio antigo, sem escolha gravada, é "A combinar". */
export function rotuloDoPagamento(pagamento: string | null, precoCents: number | null): string {
  if (precoCents === 0) return "Doação"
  return PAGAMENTOS_DOS_DESAPEGOS.find((item) => item.valor === pagamento)?.rotulo ?? "A combinar"
}

export function rotuloDaOrdem(valor: OrdemDosDesapegos): string {
  return ORDENS_DOS_DESAPEGOS.find((ordem) => ordem.valor === valor)?.rotulo ?? "Mais novos"
}
