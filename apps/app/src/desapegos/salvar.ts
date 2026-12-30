import type { QueryClient } from "@tanstack/react-query"
import { type AcaoOtimista, criarAcaoOtimista, type ResultadoDoToque } from "@/lib/acao-otimista"
import {
  type AnuncioDaLista,
  type AnuncioDetalhado,
  type ListaDoMercado,
  marcarSalvoAnuncio,
} from "@/lib/dados/mercado"
import type { NovoAviso } from "@/src/ds"
import { chaveDoAnuncio } from "./consulta"
import { mensagemDaFalha } from "./estado"

/** O item com o marcador novo, só no anúncio tocado. */
export function marcarSalvo(anuncio: AnuncioDaLista, id: string, salvo: boolean): AnuncioDaLista {
  return anuncio.id === id ? { ...anuncio, salvo } : anuncio
}

export function atualizarPagina(
  pagina: ListaDoMercado,
  id: string,
  salvo: boolean,
): ListaDoMercado {
  return {
    ...pagina,
    anuncios: pagina.anuncios.map((anuncio) => marcarSalvo(anuncio, id, salvo)),
  }
}

export type DadosDaLista = Readonly<{
  pages: readonly ListaDoMercado[]
  pageParams?: readonly unknown[]
}>

export function atualizarPaginas(dados: DadosDaLista, id: string, salvo: boolean): DadosDaLista {
  return { ...dados, pages: dados.pages.map((pagina) => atualizarPagina(pagina, id, salvo)) }
}

export function marcarSalvoNoDetalhe(
  anuncio: AnuncioDetalhado,
  id: string,
  salvo: boolean,
): AnuncioDetalhado {
  return anuncio.id === id ? { ...anuncio, salvo } : anuncio
}

export function avisoDoSalvo(salvo: boolean): string {
  return salvo ? "Anúncio salvo. Você encontra em Salvos." : "Anúncio removido dos salvos."
}

export function chaveDoSalvo(escopo: string, id: string): string {
  return `desapego-salvo:${escopo}:${id}`
}

/** Uma trava só por conta e anúncio, compartilhada entre lista e detalhe. */
const acaoCompartilhada: AcaoOtimista = criarAcaoOtimista()
const travas = new Set<string>()

export function salvoDoAnuncioEmCurso(escopo: string, id: string): boolean {
  return travas.has(chaveDoSalvo(escopo, id))
}

function atualizarCache(cliente: QueryClient, escopo: string, id: string, salvo: boolean): void {
  cliente.setQueriesData<DadosDaLista>(
    { queryKey: ["voce", escopo, "desapegos-salvos"] },
    (anterior) => (anterior === undefined ? undefined : atualizarPaginas(anterior, id, salvo)),
  )
  cliente.setQueriesData<DadosDaLista>({ queryKey: ["desapegos", escopo, "lista"] }, (anterior) =>
    anterior === undefined ? undefined : atualizarPaginas(anterior, id, salvo),
  )
  cliente.setQueryData<AnuncioDetalhado>(chaveDoAnuncio(escopo, id), (anterior) =>
    anterior === undefined ? undefined : marcarSalvoNoDetalhe(anterior, id, salvo),
  )
}

async function cancelarLeituras(cliente: QueryClient, escopo: string, id: string): Promise<void> {
  await Promise.all([
    cliente.cancelQueries({ queryKey: ["desapegos", escopo, "lista"] }),
    cliente.cancelQueries({ queryKey: ["voce", escopo, "desapegos-salvos"] }),
    cliente.cancelQueries({ queryKey: chaveDoAnuncio(escopo, id), exact: true }),
  ])
}

function invalidarAoTerminar(cliente: QueryClient, escopo: string, id: string): void {
  void cliente.invalidateQueries({ queryKey: ["desapegos", escopo, "lista"] })
  void cliente.invalidateQueries({ queryKey: ["voce", escopo, "desapegos-salvos"] })
  void cliente.invalidateQueries({ queryKey: chaveDoAnuncio(escopo, id), exact: true })
}

/**
 * Salvar ou tirar dos salvos: uma trava por conta e anúncio, cancela as
 * leituras em voo antes da mudança otimista e invalida ao terminar.
 */
export async function alternarSalvoDoAnuncio(opcoes: {
  cliente: QueryClient
  escopo: string
  id: string
  salvoAtual: boolean
  avisar: (aviso: NovoAviso) => void
  acao?: AcaoOtimista
  gravar?: (id: string, salvo: boolean) => Promise<unknown>
}): Promise<ResultadoDoToque> {
  const { cliente, escopo, id, salvoAtual, avisar } = opcoes
  const chave = chaveDoSalvo(escopo, id)
  if (travas.has(chave)) return { tipo: "ignorado" }
  travas.add(chave)
  const alvo = !salvoAtual
  try {
    await cancelarLeituras(cliente, escopo, id)
    const resultado = await (opcoes.acao ?? acaoCompartilhada).executar(chave, {
      aplicar: () => atualizarCache(cliente, escopo, id, alvo),
      reverter: () => atualizarCache(cliente, escopo, id, salvoAtual),
      gravar: () => (opcoes.gravar ?? marcarSalvoAnuncio)(id, alvo),
      mensagemDaRecusa: (falha) => mensagemDaFalha(falha, "salvar"),
    })
    if (resultado.tipo !== "ignorado") invalidarAoTerminar(cliente, escopo, id)
    if (resultado.tipo === "sucesso") {
      avisar({
        texto: avisoDoSalvo(alvo),
        desfazer: () => {
          void alternarSalvoDoAnuncio({ ...opcoes, salvoAtual: alvo })
        },
      })
    } else if (resultado.tipo === "recusa" && resultado.mensagem !== "") {
      avisar({ texto: resultado.mensagem, tipo: "erro" })
    }
    return resultado
  } finally {
    travas.delete(chave)
  }
}
