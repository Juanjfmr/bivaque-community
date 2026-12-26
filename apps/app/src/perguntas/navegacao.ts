import type { QueryClient } from "@tanstack/react-query"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { chaveDaPergunta, chaveDasSalvas } from "./consulta"
import {
  buscaDaComunidade,
  destinoDeVoltaDaPergunta,
  type FiltrosDaComunidade,
  origemInterna,
  urlDaComunidade,
} from "./filtros"

/** O mínimo que a tela precisa do roteador para navegar e voltar pelo histórico. */
export type OpcoesDeNavegacao = Readonly<{
  href?: string
  to?: string
  search?: Readonly<Record<string, string>>
  replace?: boolean
  state?: (anterior: unknown) => Record<string, unknown>
}>

export type Navegar = (opcoes: OpcoesDeNavegacao) => unknown

export type Rotador = Readonly<{
  navigate: Navegar
  history: Readonly<{ back: () => void; canGoBack?: () => boolean }>
}>

export function estadoComOrigem(
  anterior: unknown,
  origem: string,
  atualizada = false,
): Record<string, unknown> {
  const base =
    typeof anterior === "object" && anterior !== null ? (anterior as Record<string, unknown>) : {}
  return { ...base, origem, ...(atualizada ? { origemAtualizada: true } : {}) }
}

/**
 * Troca de filtro da lista. Da direita (1024 px+) a lista é lateral: os filtros
 * vão para `state.origem` e a rota continua a mesma, sem sair da conversa nem
 * remontar o campo de busca. Na lista principal, os filtros vão para o `search`
 * do roteador, com `q` sempre string.
 */
export async function irParaFiltrosDaLista({
  navegar,
  aoLado,
  caminho,
  novos,
}: {
  navegar: Navegar
  aoLado: boolean
  caminho: string
  novos: FiltrosDaComunidade
}): Promise<void> {
  if (aoLado) {
    await navegar({
      href: caminho,
      replace: true,
      state: (anterior) => estadoComOrigem(anterior, urlDaComunidade(novos), true),
    })
    return
  }
  await navegar({
    to: "/comunidade",
    search: buscaDaComunidade(novos),
    replace: true,
  })
}

export async function abrirPergunta({
  navegar,
  id,
  origem,
  substituir = false,
}: {
  navegar: Navegar
  id: string
  origem: string
  substituir?: boolean
}): Promise<void> {
  const caminho = caminhoComParametros("pergunta", { id })
  if (caminho === null) return
  await navegar({
    href: caminho,
    ...(substituir ? { replace: true } : {}),
    state: (anterior) => estadoComOrigem(anterior, origem),
  })
}

export async function irParaPerguntar({
  navegar,
  origem,
}: {
  navegar: Navegar
  origem: string
}): Promise<void> {
  const caminho = caminhoComParametros("perguntar")
  if (caminho === null) return
  await navegar({
    href: caminho,
    state: (anterior) => estadoComOrigem(anterior, origem),
  })
}

/**
 * Voltar de uma tela que registrou origem: origem interna volta no histórico
 * (a cadeia lista, perguntar, pergunta parecida preserva a lista); sem origem
 * interna, vai direto para a lista padrão.
 */
export async function voltarDaTela(
  router: Rotador,
  origem: unknown,
  direto = false,
): Promise<"historico" | "direto"> {
  const podeVoltar = router.history.canGoBack === undefined || router.history.canGoBack()
  if (!direto && origemInterna(origem) && podeVoltar) {
    router.history.back()
    return "historico"
  }
  await router.navigate({ href: destinoDeVoltaDaPergunta(origem), replace: true })
  return "direto"
}

/** Depois de publicar: só sai do formulário se a tela ainda está aberta. */
export async function aposPublicarPergunta({
  navegar,
  id,
  origem,
  aindaNaTela = true,
}: {
  navegar: Navegar
  id: string
  origem: unknown
  aindaNaTela?: boolean
}): Promise<"navegou" | "parado"> {
  if (!aindaNaTela) return "parado"
  await abrirPergunta({
    navegar,
    id,
    origem: origemInterna(origem) ? origem : "/comunidade",
    substituir: true,
  })
  return "navegou"
}

/** Depois de excluir: sai com `replace` (a pergunta some do histórico) e limpa o cache. */
export async function aposExcluirPergunta({
  router,
  cliente,
  escopo,
  perguntaId,
  origem,
  aindaNaTela = true,
}: {
  router: Rotador
  cliente: QueryClient
  escopo: string
  perguntaId: string
  origem: unknown
  aindaNaTela?: boolean
}): Promise<void> {
  try {
    if (aindaNaTela)
      await router.navigate({ href: destinoDeVoltaDaPergunta(origem), replace: true })
  } finally {
    cliente.removeQueries({ queryKey: chaveDaPergunta(escopo, perguntaId) })
    cliente.removeQueries({ queryKey: ["perguntas", escopo, "lista"] })
    cliente.removeQueries({ queryKey: chaveDasSalvas(escopo) })
    void cliente.invalidateQueries({ queryKey: ["voce", escopo, "minhas-perguntas"] })
    void cliente.invalidateQueries({ queryKey: ["voce", escopo, "perguntas-salvas"] })
  }
}

let perguntaParaIndicar = ""

/** "Eu conheço alguém" abre a pergunta já com a escolha do negócio, uma vez só. */
export function abrirJaIndicando(perguntaId: string): void {
  perguntaParaIndicar = perguntaId
}

export function consumirJaIndicando(perguntaId: string): boolean {
  if (perguntaParaIndicar !== perguntaId) return false
  perguntaParaIndicar = ""
  return true
}
