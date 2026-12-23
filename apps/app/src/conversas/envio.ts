import type { QueryClient } from "@tanstack/react-query"
import { type DetalheDaConversa, type Mensagem, novaChaveDeEnvio } from "@/lib/dados/conversas"
import { chaveDaConversa } from "./consulta"

/** O mesmo teto do banco (`dm_messages.content` e `canSendQuestion`). */
export const MAXIMO_DA_MENSAGEM = 2000

/** O que impede o envio, na ordem em que a pessoa preenche. */
export function problemaDaMensagem(texto: string): string | null {
  const limpo = texto.trim()
  if (limpo === "") return "Escreva uma mensagem."
  if (limpo.length > MAXIMO_DA_MENSAGEM) {
    return `A mensagem pode ter até ${MAXIMO_DA_MENSAGEM} caracteres.`
  }
  return null
}

type Tentativa = Readonly<{ texto: string; chave: string; minhas: number }>

const ultimaChave = new Map<string, Tentativa>()

function chaveDoMapa(escopo: string, conversaId: string): string {
  return `${escopo}|${conversaId}`
}

function quantasMinhas(mensagens: readonly Mensagem[], texto: string): number {
  return mensagens.filter((mensagem) => mensagem.minha && mensagem.conteudo.trim() === texto).length
}

/**
 * Chave de idempotência de um envio. Reenviar a MESMA tentativa (mesmo texto,
 * sem mensagem nova igual ter aparecido no servidor) reusa a chave; editar o
 * texto esquece a chave; se a mensagem que parecia ter falhado já chegou pelo
 * servidor, o mesmo texto digitado depois é mensagem nova. Vive fora do
 * componente, por conta e conversa: sair e voltar não permite duplicar.
 */
export function chaveDaMensagem(
  escopo: string,
  conversaId: string,
  texto: string,
  mensagens: readonly Mensagem[] = [],
): string {
  const mapa = chaveDoMapa(escopo, conversaId)
  const anterior = ultimaChave.get(mapa)
  const minhas = quantasMinhas(mensagens, texto)
  if (anterior !== undefined && anterior.texto === texto && minhas <= anterior.minhas) {
    return anterior.chave
  }
  const chave = novaChaveDeEnvio()
  ultimaChave.set(mapa, { texto, chave, minhas })
  return chave
}

/** Depois que o servidor confirmou, a próxima mensagem é nova. */
export function esquecerChaveDaMensagem(escopo: string, conversaId: string): void {
  ultimaChave.delete(chaveDoMapa(escopo, conversaId))
}

/**
 * Junta uma mensagem confirmada na lista sem duplicar: a consulta periódica
 * pode tê-la trazido antes da resposta do envio.
 */
export function comMensagem(mensagens: readonly Mensagem[], nova: Mensagem): readonly Mensagem[] {
  return mensagens.some((mensagem) => mensagem.id === nova.id) ? mensagens : [...mensagens, nova]
}

/** Junta páginas de mensagens em ordem, sem repetir id. */
export function juntarMensagens(
  anteriores: readonly Mensagem[],
  novas: readonly Mensagem[],
): readonly Mensagem[] {
  const vistas = new Set(anteriores.map((mensagem) => mensagem.id))
  const acrescimo = novas.filter((mensagem) => !vistas.has(mensagem.id))
  return acrescimo.length === 0 ? anteriores : [...anteriores, ...acrescimo]
}

/** O que a conversa já recebeu do servidor: as janelas acumuladas e o cursor anterior. */
export type HistoricoDaConversa = Readonly<{
  mensagens: readonly Mensagem[]
  anterior: string | null
}>

export function historicoInicial(
  dados: Pick<DetalheDaConversa, "mensagens" | "anterior">,
): HistoricoDaConversa {
  return { mensagens: dados.mensagens, anterior: dados.anterior }
}

/**
 * A janela nova do servidor entra sem apagar o que já estava: quando a janela
 * de 50 desliza, nenhuma mensagem carregada some; sem repetir id e em ordem.
 * Se nada em comum sobrou, faltam mensagens no meio: recomeça da janela, e o
 * cursor dela traz as que ficaram para trás.
 */
export function receberJanela(
  historico: HistoricoDaConversa,
  dados: Pick<DetalheDaConversa, "mensagens" | "anterior">,
): HistoricoDaConversa {
  const janela = dados.mensagens
  const vistas = new Set(historico.mensagens.map((mensagem) => mensagem.id))
  if (dados.anterior !== null && !janela.some((mensagem) => vistas.has(mensagem.id))) {
    return historicoInicial(dados)
  }
  const mensagens = juntarMensagens(historico.mensagens, janela)
  return mensagens === historico.mensagens ? historico : { ...historico, mensagens }
}

/** Página anterior entra acima do histórico acumulado, sem repetir id. */
export function receberAnteriores(
  historico: HistoricoDaConversa,
  pagina: Pick<DetalheDaConversa, "mensagens" | "anterior">,
): HistoricoDaConversa {
  return {
    mensagens: juntarMensagens(pagina.mensagens, historico.mensagens),
    anterior: pagina.anterior,
  }
}

/** Cancela a leitura em voo da conversa, põe a mensagem confirmada no cache e relê. */
export async function confirmarMensagemNaConversa(
  cliente: QueryClient,
  escopo: string,
  conversaId: string,
  mensagem: Mensagem,
): Promise<void> {
  const chave = chaveDaConversa(escopo, conversaId)
  await cliente.cancelQueries({ queryKey: chave })
  cliente.setQueryData<DetalheDaConversa>(chave, (atual) =>
    atual === undefined ? atual : { ...atual, mensagens: comMensagem(atual.mensagens, mensagem) },
  )
  void cliente.invalidateQueries({ queryKey: chave, refetchType: "all" })
}

/** O envio em curso e o último erro, por conta e conversa, para sobreviver à saída da tela. */
export type EstadoDoEnvioDaMensagem = Readonly<{
  enviando: boolean
  erro: string
  recusada: boolean
  verificacao: boolean
}>

export const ENVIO_OCIOSO: EstadoDoEnvioDaMensagem = {
  enviando: false,
  erro: "",
  recusada: false,
  verificacao: false,
}

export function chaveDoEstadoDoEnvio(escopo: string, conversaId: string) {
  return ["envio-mensagem", escopo, conversaId] as const
}

export function lerEstadoDoEnvio(
  cliente: QueryClient,
  escopo: string,
  conversaId: string,
): EstadoDoEnvioDaMensagem {
  return (
    cliente.getQueryData<EstadoDoEnvioDaMensagem>(chaveDoEstadoDoEnvio(escopo, conversaId)) ??
    ENVIO_OCIOSO
  )
}

export function guardarEstadoDoEnvio(
  cliente: QueryClient,
  escopo: string,
  conversaId: string,
  estado: EstadoDoEnvioDaMensagem,
): void {
  const chave = chaveDoEstadoDoEnvio(escopo, conversaId)
  // Sem observador, o gcTime padrão de 5 min descartaria o estado em memória.
  cliente.setQueryDefaults(chave, { gcTime: Infinity })
  cliente.setQueryData(chave, estado)
}

function mesmaChave(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((parte, i) => parte === b[i])
}

/** A instância montada acompanha o estado no cache, inclusive mudanças feitas com ela fora. */
export function acompanharEstadoDoEnvio(
  cliente: QueryClient,
  escopo: string,
  conversaId: string,
  aoMudar: () => void,
): () => void {
  const chave = chaveDoEstadoDoEnvio(escopo, conversaId)
  return cliente.getQueryCache().subscribe((evento) => {
    if (evento.type === "removed" && mesmaChave(evento.query.queryKey, chave)) aoMudar()
    else if (evento.type === "updated" && mesmaChave(evento.query.queryKey, chave)) aoMudar()
  })
}
