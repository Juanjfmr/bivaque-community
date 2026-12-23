import {
  CAMPOS_DA_ATUALIZACAO_VAZIOS,
  CAMPOS_DO_LUGAR_VAZIOS,
  type CamposDaAtualizacao,
  type CamposDoLugar,
} from "./validacao"

/**
 * Rascunho dos formulários do Guia em memória, por conta. Fechar o formulário
 * (inclusive pelo Voltar do sistema) não apaga o que foi digitado; sucesso limpa.
 * A chave é o escopo da conta: uma conta nunca lê o rascunho da outra.
 */
const lugares = new Map<string, CamposDoLugar>()
const atualizacoes = new Map<string, CamposDaAtualizacao>()

export function lerRascunhoDoLugar(escopo: string): CamposDoLugar {
  return lugares.get(escopo) ?? CAMPOS_DO_LUGAR_VAZIOS
}

export function guardarRascunhoDoLugar(escopo: string, campos: CamposDoLugar): void {
  lugares.set(escopo, campos)
}

export function limparRascunhoDoLugar(escopo: string): void {
  lugares.delete(escopo)
}

export function chaveDaAtualizacao(escopo: string, id: string): string {
  return `${escopo}|${id}`
}

export function lerRascunhoDaAtualizacao(escopo: string, id: string): CamposDaAtualizacao {
  return atualizacoes.get(chaveDaAtualizacao(escopo, id)) ?? CAMPOS_DA_ATUALIZACAO_VAZIOS
}

export function guardarRascunhoDaAtualizacao(
  escopo: string,
  id: string,
  campos: CamposDaAtualizacao,
): void {
  atualizacoes.set(chaveDaAtualizacao(escopo, id), campos)
}

export function limparRascunhoDaAtualizacao(escopo: string, id: string): void {
  atualizacoes.delete(chaveDaAtualizacao(escopo, id))
}

export function limparRascunhosDoGuia(): void {
  lugares.clear()
  atualizacoes.clear()
}
