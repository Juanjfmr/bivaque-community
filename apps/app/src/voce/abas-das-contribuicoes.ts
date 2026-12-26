export const ABAS_DAS_CONTRIBUICOES = ["indicacoes", "perguntas", "desapegos"] as const

export type AbaDasContribuicoes = (typeof ABAS_DAS_CONTRIBUICOES)[number]

/** A aba de `/voce?opcao=contribuicoes&aba=...`; valor desconhecido abre Indicações. */
export function abaDasContribuicoes(searchStr: string): AbaDasContribuicoes {
  const pedida = new URLSearchParams(searchStr).get("aba")
  return ABAS_DAS_CONTRIBUICOES.find((aba) => aba === pedida) ?? "indicacoes"
}

export function caminhoDasContribuicoes(aba: AbaDasContribuicoes): string {
  return `/voce?opcao=contribuicoes&aba=${aba}`
}
