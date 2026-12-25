import { type Aba, type NomeDeRota, rotaPeloCaminho, rotaPorNome } from "@/lib/navegacao/rotas"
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

export type NomeDeCriar = Extract<
  NomeDeRota,
  "perguntar" | "sugerir-negocio" | "anunciar" | "meu-negocio"
>

/** O botão Criar: só o que já tem tela no app. O texto de apoio, só do celular, mora em
 *  CriarNoCelular: aqui ele pesaria na abertura. */
export const ACOES_DE_CRIAR: readonly {
  nome: NomeDeCriar
  rotulo: string
  icone: NomeIcone
}[] = [
  {
    nome: "perguntar",
    rotulo: "Fazer uma pergunta",
    icone: "forum",
  },
  {
    nome: "sugerir-negocio",
    rotulo: "Sugerir um negócio",
    icone: "thumb_up",
  },
  {
    nome: "anunciar",
    rotulo: "Anunciar um desapego",
    icone: "sell",
  },
  {
    nome: "meu-negocio",
    rotulo: "Cuidar do meu negócio",
    icone: "storefront",
  },
]

export type AcaoDeCriar = Readonly<{
  rotulo: string
  icone: NomeIcone
  aoEscolher: () => void
}>
