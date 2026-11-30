/**
 * As lentes do Início (V1-002, ADR-20261130 §Lentes).
 *
 * Cidade é o padrão e vem do perfil. Bairro existe só para quem tem bairro no
 * perfil: sem ele a opção some e o conteúdo da cidade aparece inteiro. Vila não
 * é lente: não há dado de vila no banco e nenhuma coluna é criada para isso.
 *
 * A rota `/api/app/inicio` tem a mesma lista e a mesma regra no servidor, que é
 * a fonte da verdade (o bairro vem da sessão). Este módulo só decide o que a
 * tela oferece e qual lente pedir.
 */

export const LENTES = ["cidade", "bairro"] as const

export type Lente = (typeof LENTES)[number]

export const LENTE_PADRAO: Lente = "cidade"

export type OpcaoDeLente = Readonly<{ id: Lente; rotulo: string }>

function temBairro(bairro: string | null): boolean {
  return bairro !== null && bairro.trim() !== ""
}

/** A lente escrita de fora: só uma das opções exatas; qualquer outra coisa é `null`. */
export function lerLente(valor: unknown): Lente | null {
  if (typeof valor !== "string") return null
  return (LENTES as readonly string[]).includes(valor) ? (valor as Lente) : null
}

/** Bairro só vale com bairro no perfil; sem ele, a lente efetiva é a cidade. */
export function lenteEfetiva(pedida: Lente, bairro: string | null): Lente {
  return pedida === "bairro" && temBairro(bairro) ? "bairro" : "cidade"
}

/** As lentes que a tela oferece: Bairro some quando o perfil não tem bairro. */
export function opcoesDeLente(bairro: string | null): readonly OpcaoDeLente[] {
  const cidade: OpcaoDeLente = { id: "cidade", rotulo: "Cidade" }
  return temBairro(bairro) ? [cidade, { id: "bairro", rotulo: "Bairro" }] : [cidade]
}
