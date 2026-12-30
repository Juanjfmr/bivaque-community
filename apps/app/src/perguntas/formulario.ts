import type { DadosDaPergunta } from "@/lib/dados/criar"
import { errosDaPergunta } from "@/src/criar/formularios"

/**
 * A régua local repete os limites do servidor (apps/web):
 * - pergunta: título de 8 a 300 (`lib/indications/indications.ts`, usado por
 *   `lib/recommendations/create.ts`);
 * - assunto (o texto de detalhes): até 60 (`lib/recommendations/create.ts`);
 * - resposta: de 5 a 2000 (`lib/recommendations/reply.ts`).
 */
export const MINIMO_DA_PERGUNTA = 8
export const LIMITES_DA_RESPOSTA = { minimo: 5, maximo: 2000 } as const

export function problemaDaResposta(texto: string): string | null {
  const limpo = texto.trim()
  if (limpo.length < LIMITES_DA_RESPOSTA.minimo) {
    return `Escreva uma resposta com pelo menos ${LIMITES_DA_RESPOSTA.minimo} caracteres.`
  }
  if (limpo.length > LIMITES_DA_RESPOSTA.maximo) {
    return `Encurte a resposta para até ${LIMITES_DA_RESPOSTA.maximo} caracteres.`
  }
  return null
}

/** A linha embaixo da caixa: diz o que vai aparecer e se já dá para enviar. */
export function dicaDaResposta(texto: string): string {
  const { minimo, maximo } = LIMITES_DA_RESPOSTA
  if (texto.trim() === "") return "Seu nome aparece na resposta."
  if (texto.trim().length < minimo) return "Escreva um pouco mais."
  return texto.length >= maximo * 0.9 ? `${texto.length} de ${maximo}` : "Pronto para enviar"
}

export type RascunhoDaPergunta = Readonly<{ titulo: string; texto: string; topico: string }>

export type ErrosDoFormularioDaPergunta = Readonly<{ titulo?: string; texto?: string }>

export function errosDoFormularioDaPergunta(
  entrada: RascunhoDaPergunta,
): ErrosDoFormularioDaPergunta {
  const erros = errosDaPergunta({ titulo: entrada.titulo, assunto: entrada.texto })
  return {
    ...(erros.titulo !== undefined ? { titulo: erros.titulo } : {}),
    ...(erros.assunto !== undefined ? { texto: "Os detalhes vão até 60 caracteres." } : {}),
  }
}

export function problemaDaPergunta(entrada: RascunhoDaPergunta): string | null {
  const erros = errosDoFormularioDaPergunta(entrada)
  return erros.titulo ?? erros.texto ?? null
}

export function dadosDaPergunta(entrada: RascunhoDaPergunta): DadosDaPergunta {
  return {
    titulo: entrada.titulo.trim(),
    assunto: entrada.texto.trim(),
    topico: entrada.topico,
  }
}
