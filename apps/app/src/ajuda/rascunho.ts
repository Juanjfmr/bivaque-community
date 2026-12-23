import type { AssuntoDeAjuda } from "@bivaque/contracts/ajuda"
import { ASSUNTOS_DO_PEDIDO } from "./conteudo"
import {
  armazenamentoEmMemoria,
  limparMemoriaDeAjuda,
  limparRascunhosDeAjudaOrfaos,
} from "./memoria"

export { limparMemoriaDeAjuda, limparRascunhosDeAjudaOrfaos }

/**
 * Rascunho do pedido de ajuda: assunto e texto ficam separados pelo escopo.
 * Com conta, ficam neste aparelho e são apagados ao sair; sem conta, ficam só
 * em memória enquanto o app está aberto (o escopo sem conta é sorteado a cada
 * abertura). O contato nunca entra aqui.
 */
export type RascunhoDeAjuda = Readonly<{
  assunto: AssuntoDeAjuda | ""
  texto: string
  chave: string | null
}>

export const RASCUNHO_DE_AJUDA_VAZIO: RascunhoDeAjuda = { assunto: "", texto: "", chave: null }

const PREFIXO = "bivaque:ajuda:"

function ehAssunto(valor: string): valor is AssuntoDeAjuda {
  return ASSUNTOS_DO_PEDIDO.some((item) => item.valor === valor)
}

function chaveDe(escopo: string): string {
  return `${PREFIXO}${escopo}`
}

function padrao(): Storage | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** Onde o rascunho desta sessão vive: no aparelho com conta; sem conta, só em memória. */
export function armazenamentoDeAjuda(
  comConta: boolean,
  armazenamento: Storage | null = padrao(),
): Storage | null {
  return comConta ? armazenamento : armazenamentoEmMemoria
}

export function lerRascunhoDeAjuda(
  escopo: string,
  armazenamento: Storage | null = padrao(),
): RascunhoDeAjuda {
  if (armazenamento === null) return RASCUNHO_DE_AJUDA_VAZIO
  try {
    const bruto: unknown = JSON.parse(armazenamento.getItem(chaveDe(escopo)) ?? "null")
    if (bruto === null || typeof bruto !== "object" || Array.isArray(bruto)) {
      return RASCUNHO_DE_AJUDA_VAZIO
    }
    const salvo = bruto as Record<string, unknown>
    const assunto = typeof salvo["assunto"] === "string" ? salvo["assunto"] : ""
    const texto = typeof salvo["texto"] === "string" ? salvo["texto"] : ""
    const chave =
      typeof salvo["chave"] === "string" && salvo["chave"] !== "" ? salvo["chave"] : null
    return { assunto: ehAssunto(assunto) ? assunto : "", texto, chave }
  } catch {
    return RASCUNHO_DE_AJUDA_VAZIO
  }
}

function removerRascunhoDeAjuda(escopo: string, armazenamento: Storage | null): void {
  if (armazenamento === null) return
  try {
    armazenamento.removeItem(chaveDe(escopo))
  } catch {
    /* O chamado já foi enviado. */
  }
}

export function guardarRascunhoDeAjuda(
  escopo: string,
  rascunho: RascunhoDeAjuda,
  armazenamento: Storage | null = padrao(),
): void {
  if (rascunho.assunto === "" && rascunho.texto.trim() === "") {
    removerRascunhoDeAjuda(escopo, armazenamento)
    return
  }
  if (armazenamento === null) return
  try {
    armazenamento.setItem(
      chaveDe(escopo),
      JSON.stringify({
        assunto: rascunho.assunto,
        texto: rascunho.texto,
        chave: rascunho.chave,
      }),
    )
  } catch {
    /* Aparelho sem espaço: o texto em memória continua. */
  }
}

export function apagarRascunhoDeAjuda(
  escopo: string,
  armazenamento: Storage | null = padrao(),
  enviado?: Readonly<{ assunto: AssuntoDeAjuda; texto: string }>,
): void {
  if (enviado !== undefined) {
    const atual = lerRascunhoDeAjuda(escopo, armazenamento)
    if (atual.assunto !== enviado.assunto || atual.texto.trim() !== enviado.texto.trim()) return
  }
  removerRascunhoDeAjuda(escopo, armazenamento)
}

/** Alterar assunto ou texto descarta a chave: a próxima tentativa gera outra. */
export function mudarRascunhoDeAjuda(
  atual: RascunhoDeAjuda,
  mudanca: Readonly<{ assunto?: AssuntoDeAjuda | ""; texto?: string }>,
): RascunhoDeAjuda {
  return {
    assunto: mudanca.assunto ?? atual.assunto,
    texto: mudanca.texto ?? atual.texto,
    chave: null,
  }
}
