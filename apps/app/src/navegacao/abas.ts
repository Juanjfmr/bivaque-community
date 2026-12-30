import { type Aba, rotaPeloCaminho, rotaPorNome } from "@/lib/navegacao/rotas"
import type { NomeIcone } from "@/src/ds"

export type AbaPrincipal = Readonly<{
  aba: Aba
  rotulo: string
  icone: NomeIcone
  caminho: string
}>

/** Ordem fixa das quatro abas: Explorar, Comunidade, Negócios, Você. */
export const ABAS_PRINCIPAIS: readonly AbaPrincipal[] = [
  { aba: "inicio", rotulo: "Explorar", icone: "explore", caminho: "/" },
  { aba: "comunidade", rotulo: "Comunidade", icone: "forum", caminho: "/comunidade" },
  { aba: "mercado", rotulo: "Negócios", icone: "storefront", caminho: "/negocios" },
  { aba: "voce", rotulo: "Você", icone: "account_circle", caminho: "/voce" },
]

export function abaDoCaminho(caminho: string): Aba | null {
  const direta = ABAS_PRINCIPAIS.find((item) => item.caminho === caminho)
  if (direta !== undefined) return direta.aba
  const nome = rotaPeloCaminho(caminho)?.nome
  const dono = nome === undefined ? undefined : rotaPorNome(nome)?.dono
  if (dono === "sem-aba") return null
  return dono === "comunidade" || dono === "mercado" || dono === "voce" ? dono : "inicio"
}

const TELAS_DE_COLUNA = [
  /^\/comunidade$/,
  /^\/pergunta\/[^/]+$/,
  /^\/anuncio\/[^/]+$/,
  /^\/negocios$/,
  /^\/negocio\/[^/]+$/,
  /^\/guia$/,
  /^\/guia\/[^/]+$/,
  /^\/voce$/,
  /^\/salvos$/,
  /^\/bloqueados$/,
  /^\/conversas$/,
  /^\/conversa\/[^/]+$/,
  /^\/mudanca$/,
  /^\/meu-negocio$/,
]

/**
 * Telas que no computador ocupam a altura toda em colunas com rolagem própria
 * (lista e detalhe). Nas demais a própria moldura rola a página.
 */
export function temColunasProprias(caminho: string): boolean {
  return TELAS_DE_COLUNA.some((padrao) => padrao.test(caminho))
}
