import type { AcaoOtimista, ResultadoDoToque } from "@/lib/acao-otimista"
import type { ListaDeNegocios, Negocio, ResumoDoNegocio } from "@/lib/dados/negocios"

/** O resumo com o favorito novo, só no item tocado. */
export function marcarSalvo(negocio: ResumoDoNegocio, id: string, salvo: boolean): ResumoDoNegocio {
  return negocio.id === id ? { ...negocio, salvo } : negocio
}

export function atualizarPagina(
  pagina: ListaDeNegocios,
  id: string,
  salvo: boolean,
): ListaDeNegocios {
  return { ...pagina, negocios: pagina.negocios.map((negocio) => marcarSalvo(negocio, id, salvo)) }
}

export type DadosDaLista = Readonly<{
  pages: readonly ListaDeNegocios[]
  pageParams?: readonly unknown[]
}>

/** Atualiza o favorito em todas as páginas carregadas da lista. */
export function atualizarPaginas(dados: DadosDaLista, id: string, salvo: boolean): DadosDaLista {
  return { ...dados, pages: dados.pages.map((pagina) => atualizarPagina(pagina, id, salvo)) }
}

export function atualizarFicha(ficha: Negocio, id: string, salvo: boolean): Negocio {
  return ficha.id === id ? { ...ficha, salvo } : ficha
}

export function avisoDoSalvo(salvo: boolean): string {
  return salvo ? "Salvo" : "Removido dos salvos"
}

/** A trava é por conta e negócio: lista e ficha compartilham a mesma chave. */
export function chaveDoSalvo(escopo: string, id: string): string {
  return `salvo:${escopo}:${id}`
}

/**
 * Um toque em salvar: aplica na hora, grava e, se o servidor recusar, devolve
 * o estado anterior pelo `reverter`. A chave da ação otimista impede gravação
 * dobrada do mesmo item (inclusive entre lista e ficha).
 */
export function alternarSalvoOtimista(opcoes: {
  acao: AcaoOtimista
  id: string
  chave?: string
  salvoAtual: boolean
  aplicar: (alvo: boolean) => void
  reverter: () => void
  gravar: (alvo: boolean) => Promise<unknown>
  mensagemDaRecusa: (falha: unknown) => string
}): Promise<ResultadoDoToque> {
  const alvo = !opcoes.salvoAtual
  return opcoes.acao.executar(opcoes.chave ?? `salvo:${opcoes.id}`, {
    aplicar: () => opcoes.aplicar(alvo),
    reverter: opcoes.reverter,
    gravar: () => opcoes.gravar(alvo),
    mensagemDaRecusa: opcoes.mensagemDaRecusa,
  })
}
