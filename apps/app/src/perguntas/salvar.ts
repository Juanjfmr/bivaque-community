import type { QueryClient } from "@tanstack/react-query"
import type { AcaoOtimista, ResultadoDoToque } from "@/lib/acao-otimista"
import { criarAcaoOtimista } from "@/lib/acao-otimista"
import { marcarSalvaPergunta, type PerguntaDaConversa } from "@/lib/dados/perguntas"
import type { NovoAviso } from "@/src/ds"
import { chaveDaPergunta, chaveDasSalvas } from "./consulta"
import { mensagemDaFalha } from "./estado"

/** Os ids das perguntas que a pessoa segue, sem repetir. */
export function comIdSalvo(ids: readonly string[], id: string, salva: boolean): readonly string[] {
  if (salva) return ids.includes(id) ? ids : [...ids, id]
  return ids.filter((item) => item !== id)
}

/** A conversa aberta com o novo estado de salva, só quando é a mesma pergunta. */
export function comPerguntaSalva(
  conversa: PerguntaDaConversa,
  id: string,
  salva: boolean,
): PerguntaDaConversa {
  if (conversa.pergunta.id !== id) return conversa
  return { ...conversa, pergunta: { ...conversa.pergunta, salva } }
}

export function avisoDaSalva(salva: boolean): string {
  return salva ? "Pergunta salva. Você acompanha as respostas." : "Pergunta removida dos salvos."
}

/** `undefined` é salvas que ainda não carregaram: não dá para afirmar que não está salva. */
export function estadoDaSalva(
  salvas: readonly string[] | undefined,
  id: string,
): "salva" | "nao-salva" | "desconhecida" {
  if (salvas === undefined) return "desconhecida"
  return salvas.includes(id) ? "salva" : "nao-salva"
}

/** Uma trava só por conta e pergunta, compartilhada pela lista e pela conversa. */
const acaoCompartilhada: AcaoOtimista = criarAcaoOtimista()
const travas = new Set<string>()

export function chaveDaSalva(escopo: string, id: string): string {
  return `${escopo}:${id}`
}

export function salvaEmCurso(escopo: string, id: string): boolean {
  return travas.has(chaveDaSalva(escopo, id))
}

function atualizarCache(cliente: QueryClient, escopo: string, id: string, salva: boolean): void {
  const salvas = cliente.getQueryData<readonly string[]>(chaveDasSalvas(escopo))
  if (salvas !== undefined) {
    cliente.setQueryData<readonly string[]>(chaveDasSalvas(escopo), comIdSalvo(salvas, id, salva))
  }
  const conversa = cliente.getQueryData<PerguntaDaConversa>(chaveDaPergunta(escopo, id))
  if (conversa !== undefined) {
    cliente.setQueryData<PerguntaDaConversa>(
      chaveDaPergunta(escopo, id),
      comPerguntaSalva(conversa, id, salva),
    )
  }
}

async function cancelarLeituras(cliente: QueryClient, escopo: string, id: string): Promise<void> {
  await Promise.all([
    cliente.cancelQueries({ queryKey: chaveDasSalvas(escopo), exact: true }),
    cliente.cancelQueries({ queryKey: chaveDaPergunta(escopo, id), exact: true }),
  ])
}

function invalidarAoTerminar(cliente: QueryClient, escopo: string, id: string): void {
  void cliente.invalidateQueries({ queryKey: chaveDasSalvas(escopo), exact: true })
  void cliente.invalidateQueries({ queryKey: chaveDaPergunta(escopo, id), exact: true })
}

/**
 * Salvar/tirar dos salvos: uma trava por conta e pergunta, cancela as leituras
 * em voo antes da mudança otimista, não inventa lista de salvas quando ela ainda
 * não chegou e invalida ao terminar para reconciliar com o servidor.
 */
export async function alternarSalvaDaPergunta(opcoes: {
  cliente: QueryClient
  escopo: string
  id: string
  salvaAtual: boolean
  avisar: (aviso: NovoAviso) => void
  acao?: AcaoOtimista
  gravar?: (id: string, salva: boolean) => Promise<unknown>
}): Promise<ResultadoDoToque> {
  const { cliente, escopo, id, salvaAtual, avisar } = opcoes
  const chave = chaveDaSalva(escopo, id)
  if (travas.has(chave)) return { tipo: "ignorado" }
  travas.add(chave)
  const alvo = !salvaAtual
  try {
    await cancelarLeituras(cliente, escopo, id)
    const resultado = await (opcoes.acao ?? acaoCompartilhada).executar(chave, {
      aplicar: () => atualizarCache(cliente, escopo, id, alvo),
      reverter: () => atualizarCache(cliente, escopo, id, salvaAtual),
      gravar: () => (opcoes.gravar ?? marcarSalvaPergunta)(id, alvo),
      mensagemDaRecusa: (falha) => mensagemDaFalha(falha, "salvar"),
    })
    if (resultado.tipo !== "ignorado") invalidarAoTerminar(cliente, escopo, id)
    if (resultado.tipo === "sucesso") {
      avisar({
        texto: avisoDaSalva(alvo),
        desfazer: () => {
          void alternarSalvaDaPergunta({ ...opcoes, salvaAtual: alvo })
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
