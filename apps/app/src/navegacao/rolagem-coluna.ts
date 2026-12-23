import { lerRolagem } from "./rolagem"

/* Colunas de lista e de detalhe rolam sozinhas e cada uma guarda onde parou. */
const COLUNAS = new Map<string, number>()

export function guardarRolagemDaColuna(chave: string, topo: number): void {
  if (!Number.isFinite(topo) || topo <= 0) COLUNAS.delete(chave)
  else COLUNAS.set(chave, topo)
}

export function lerRolagemDaColuna(chave: string): number {
  return COLUNAS.get(chave) ?? 0
}

/** Ao cruzar o corte para colunas, a posição visível da página vira a da coluna. */
export function transferirRolagemDaPaginaParaColuna(chave: string, pagina: string): number {
  const topo = lerRolagem(pagina)
  guardarRolagemDaColuna(chave, topo)
  return topo
}

/** Ao cruzar o corte para uma coluna, a posição da coluna volta para a página. */
export function transferirRolagemDaColunaParaPagina(chave: string): number {
  return lerRolagemDaColuna(chave)
}

export function limparRolagensDaColuna(): void {
  COLUNAS.clear()
}
