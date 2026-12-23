/** Chaves e rótulos dos desapegos: as mesmas listas fechadas do servidor. */

export type CategoriaDeDesapego =
  | "casa_moveis"
  | "eletronicos"
  | "esporte"
  | "infantil"
  | "veiculos"
  | "outros"

export type CondicaoDeDesapego = "new" | "used"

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
  { valor: "used", rotulo: "Usado" },
]

export const ORDENS_DOS_DESAPEGOS: readonly Readonly<{
  valor: OrdemDosDesapegos
  rotulo: string
}>[] = [
  { valor: "recent", rotulo: "Mais recentes" },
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

export function rotuloDaOrdem(valor: OrdemDosDesapegos): string {
  return ORDENS_DOS_DESAPEGOS.find((ordem) => ordem.valor === valor)?.rotulo ?? "Mais recentes"
}
