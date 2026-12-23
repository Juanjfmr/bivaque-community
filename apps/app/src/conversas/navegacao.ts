import { caminhoComParametros } from "@/lib/navegacao/rotas"

export type OpcoesDeNavegacao = Readonly<{
  href: string
  replace?: boolean
}>

export type Navegar = (opcoes: OpcoesDeNavegacao) => unknown

export type Rotador = Readonly<{
  navigate: (opcoes: OpcoesDeNavegacao) => unknown
  history: Readonly<{ back: () => void; canGoBack?: () => boolean }>
}>

export const CAMINHO_DAS_CONVERSAS = caminhoComParametros("conversas") ?? "/conversas"

/** O recorte de Desapegos da Comunidade: o vazio da caixa leva a ele. */
export function caminhoDosDesapegos(): string {
  return caminhoComParametros("comunidade") === null
    ? "/comunidade?aba=desapegos"
    : `${caminhoComParametros("comunidade")}?aba=desapegos`
}

export function caminhoDaConversa(id: string): string | null {
  return caminhoComParametros("conversa", { id })
}

export async function abrirConversa({
  navegar,
  id,
  substituir = false,
}: {
  navegar: Navegar
  id: string
  substituir?: boolean
}): Promise<boolean> {
  const caminho = caminhoDaConversa(id)
  if (caminho === null) return false
  await navegar({ href: caminho, ...(substituir ? { replace: true } : {}) })
  return true
}

/**
 * Volta da conversa: pelo histórico quando há pra onde voltar; senão vai à
 * caixa com `replace`, para o Voltar não cair de novo na mesma conversa.
 */
export async function voltarParaConversas(router: Rotador): Promise<"historico" | "direto"> {
  const podeVoltar = router.history.canGoBack === undefined || router.history.canGoBack()
  if (podeVoltar) {
    router.history.back()
    return "historico"
  }
  await router.navigate({ href: CAMINHO_DAS_CONVERSAS, replace: true })
  return "direto"
}

/** Abre a caixa de conversas (entrada pelos Avisos). */
export async function abrirCaixaDeConversas(navegar: Navegar): Promise<void> {
  await navegar({ href: CAMINHO_DAS_CONVERSAS })
}
