export const CATEGORIAS_DO_GUIA = ["school", "hospital", "transporter", "courier"] as const
export type CategoriaDoGuia = (typeof CATEGORIAS_DO_GUIA)[number]

export type EntradaDoGuia = Readonly<{
  id: string
  categoria: CategoriaDoGuia
  nome: string
  descricao: string
  site: string | null
  telefone: string | null
  salvo: boolean
}>
