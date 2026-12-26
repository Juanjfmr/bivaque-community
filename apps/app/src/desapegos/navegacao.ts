import { caminhoComParametros } from "@/lib/navegacao/rotas"
import {
  FILTROS_DOS_DESAPEGOS_VAZIOS,
  type FiltrosDosDesapegos,
  urlDosDesapegos,
} from "./filtros-url"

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

export const LISTA_DE_DESAPEGOS = urlDosDesapegos(FILTROS_DOS_DESAPEGOS_VAZIOS)

const ORIGENS_INTERNAS =
  /^\/(?:comunidade|cidade\/[^/?#]+|anunciar|anuncio\/[^/?#]+(?:\/editar)?)(?:[?#].*)?$/

export function estadoComOrigem(
  anterior: unknown,
  origem: string,
  atualizada = false,
): Record<string, unknown> {
  const base =
    typeof anterior === "object" && anterior !== null ? (anterior as Record<string, unknown>) : {}
  const { origemAtualizada: _anterior, ...resto } = base
  return { ...resto, origem, ...(atualizada ? { origemAtualizada: true } : {}) }
}

/** Só endereços do próprio app servem de origem para o Voltar. */
export function origemInterna(origem: unknown): origem is string {
  return typeof origem === "string" && !origem.startsWith("//") && ORIGENS_INTERNAS.test(origem)
}

export function destinoDeVolta(origem: unknown, padrao: string): string {
  return origemInterna(origem) ? origem : padrao
}

/**
 * Volta pelo histórico quando a origem é interna; se o filtro mudou na lista
 * lateral, vai direto para a origem atualizada; sem origem, vai ao padrão.
 */
export async function voltarDaTela(
  router: Rotador,
  origem: unknown,
  padrao: string,
  atualizada = false,
): Promise<"historico" | "direto"> {
  const podeVoltar = router.history.canGoBack === undefined || router.history.canGoBack()
  if (!atualizada && origemInterna(origem) && podeVoltar) {
    router.history.back()
    return "historico"
  }
  await router.navigate({ href: destinoDeVolta(origem, padrao), replace: true })
  return "direto"
}

export function caminhoDoAnuncio(id: string): string | null {
  return caminhoComParametros("anuncio", { id })
}

export function caminhoDaEdicaoDoAnuncio(id: string): string | null {
  return caminhoComParametros("editar-anuncio", { id })
}

export async function abrirAnuncio({
  navegar,
  id,
  origem,
  substituir = false,
  atualizada = false,
}: {
  navegar: Navegar
  id: string
  origem: string
  substituir?: boolean
  atualizada?: boolean
}): Promise<void> {
  const caminho = caminhoDoAnuncio(id)
  if (caminho === null) return
  await navegar({
    href: caminho,
    ...(substituir ? { replace: true } : {}),
    state: (anterior) => estadoComOrigem(anterior, origem, atualizada),
  })
}

export async function abrirAnunciar({
  navegar,
  origem,
}: {
  navegar: Navegar
  origem: string
}): Promise<void> {
  const caminho = caminhoComParametros("anunciar")
  if (caminho === null) return
  await navegar({
    href: caminho,
    state: (anterior) => estadoComOrigem(anterior, origem),
  })
}

export async function abrirEdicaoDoAnuncio({
  navegar,
  id,
  origem,
}: {
  navegar: Navegar
  id: string
  origem: unknown
}): Promise<void> {
  const caminho = caminhoDaEdicaoDoAnuncio(id)
  if (caminho === null) return
  await navegar({
    href: caminho,
    state: (anterior) => estadoComOrigem(anterior, destinoDeVolta(origem, LISTA_DE_DESAPEGOS)),
  })
}

/**
 * Troca de filtro da lista. Na lista lateral (computador), os filtros vão para
 * `state.origem` e a rota continua a mesma; na lista principal, vão para a URL.
 */
export async function irParaFiltrosDosDesapegos({
  navegar,
  aoLado,
  caminho,
  novos,
}: {
  navegar: Navegar
  aoLado: boolean
  caminho: string
  novos: FiltrosDosDesapegos
}): Promise<void> {
  if (aoLado) {
    await navegar({
      href: caminho,
      replace: true,
      state: (anterior) => estadoComOrigem(anterior, urlDosDesapegos(novos), true),
    })
    return
  }
  await navegar({ href: urlDosDesapegos(novos), replace: true })
}

/** Depois de publicar: só sai do formulário se a tela ainda está aberta. */
export async function aposPublicarDesapego({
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
  const caminho = caminhoDoAnuncio(id)
  if (caminho === null) return "parado"
  await navegar({
    href: caminho,
    replace: true,
    state: (anterior) => estadoComOrigem(anterior, destinoDeVolta(origem, LISTA_DE_DESAPEGOS)),
  })
  return "navegou"
}

/** Depois de editar: volta ao detalhe anterior quando veio dele. */
export async function aposEditarDesapego({
  router,
  navegar,
  id,
  origem,
  aindaNaTela = true,
}: {
  router: Rotador
  navegar: Navegar
  id: string
  origem: unknown
  aindaNaTela?: boolean
}): Promise<"historico" | "direto" | "parado"> {
  if (!aindaNaTela) return "parado"
  const podeVoltar = router.history.canGoBack === undefined || router.history.canGoBack()
  if (origemInterna(origem) && podeVoltar) {
    router.history.back()
    return "historico"
  }
  const caminho = caminhoDoAnuncio(id)
  if (caminho === null) return "parado"
  await navegar({
    href: caminho,
    replace: true,
    state: (anterior) => estadoComOrigem(anterior, destinoDeVolta(origem, LISTA_DE_DESAPEGOS)),
  })
  return "direto"
}
