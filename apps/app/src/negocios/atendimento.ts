import type { Pausa, ResumoDoNegocio } from "@/lib/dados/negocios"
import type { NomeIcone, Status } from "@/src/ds"
import { atendeEmLoja } from "./mensagem"

/** F07 — como o negócio atende, o que aceita de pagamento e o aviso de pausa. */

type Opcao = Readonly<{ id: string; rotulo: string }>

/** Na ordem e com os códigos do servidor (`app-atendimento.ts`); um teste confere os dois. */
export const MODOS: readonly (Opcao & Readonly<{ icone: NomeIcone }>)[] = [
  { id: "em_casa", rotulo: "Atende em casa", icone: "home" },
  { id: "entrega", rotulo: "Faz entrega", icone: "local_shipping" },
  { id: "retirada", rotulo: "Retirada no local", icone: "storefront" },
  { id: "encomenda", rotulo: "Por encomenda", icone: "event" },
  { id: "hora_marcada", rotulo: "Hora marcada", icone: "schedule" },
  { id: "orcamento_gratis", rotulo: "Orçamento grátis", icone: "docs" },
  { id: "garantia", rotulo: "Dá garantia", icone: "verified_user" },
  { id: "emergencia", rotulo: "Atende emergência", icone: "warning" },
]

export const FORMAS: readonly Opcao[] = [
  { id: "pix", rotulo: "Pix" },
  { id: "dinheiro", rotulo: "Dinheiro" },
  { id: "debito", rotulo: "Cartão de débito" },
  { id: "credito", rotulo: "Cartão de crédito" },
  { id: "parcelado", rotulo: "Parcelado" },
]

export function modosDe(codigos: readonly string[]) {
  return MODOS.filter((modo) => codigos.includes(modo.id))
}

/** "Pix, Dinheiro e Parcelado"; código que o app não conhece fica de fora. */
export function textoDoPagamento(codigos: readonly string[]): string {
  const formas = FORMAS.filter((forma) => codigos.includes(forma.id)).map((forma) => forma.rotulo)
  return formas.length < 2
    ? formas.join("")
    : `${formas.slice(0, -1).join(", ")} e ${formas.at(-1)}`
}

/** "10 de janeiro", a partir de AAAA-MM-DD, sem mudar de dia com o fuso do aparelho. */
export function diaPorExtenso(dia: string): string {
  return new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  })
}

/** O aviso do dono, do jeito que as famílias leem. Férias valem mais do que "hoje". */
export function statusDaPausa(pausa: Pausa | null | undefined, categoria: string): Status | null {
  if (pausa === null || pausa === undefined) return null
  if (pausa.voltaEm !== null) {
    return { tom: "fe", forte: "De férias", resto: ` · volta em ${diaPorExtenso(pausa.voltaEm)}` }
  }
  if (!pausa.hoje) return null
  return { tom: "fe", forte: atendeEmLoja(categoria) ? "Fechado hoje" : "Não atende hoje" }
}

/**
 * O que a linha e a página dizem do horário. O aviso do dono vale mais; com o filtro Amanhã,
 * a linha mostra as horas de amanhã. Sem dias e horas marcados, nada.
 */
export function statusDoNegocio(
  negocio: Pick<ResumoDoNegocio, "pausa" | "categoria" | "agora">,
  paraAmanha = false,
): Status | null {
  const { pausa, categoria, agora } = negocio
  const deAmanha = paraAmanha ? agora?.amanha : null
  if (pausa !== undefined && !(deAmanha && pausa.voltaEm === null))
    return statusDaPausa(pausa, categoria)
  if (agora === undefined) return null
  if (deAmanha) return { tom: "ok", forte: `Amanhã, ${deAmanha}` }
  return statusDoHorario(agora, categoria)
}

export function statusDoHorario(
  { tom, detalhe }: Readonly<{ tom: "ok" | "fim" | "fe"; detalhe: string }>,
  categoria: string,
): Status {
  if (tom === "fim") return { tom, forte: `Fecha ${detalhe}` }
  if (tom === "fe") return { tom, forte: "Fechado", ...(detalhe ? { resto: ` · ${detalhe}` } : {}) }
  const verbo = atendeEmLoja(categoria) ? "Aberto" : "Atende"
  return detalhe === "24 horas"
    ? { tom, forte: `${verbo} 24 horas` }
    : { tom, forte: verbo, resto: ` ${detalhe}` }
}

export const DIAS_DE_FERIAS_MAX = 180

/** AAAA-MM-DD no fuso do aparelho, somando dias. O servidor confere pelo dia da cidade. */
export function diaISO(mais = 0, agora = new Date()): string {
  const dia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + mais, 12)
  const doisDigitos = (numero: number) => String(numero).padStart(2, "0")
  return `${dia.getFullYear()}-${doisDigitos(dia.getMonth() + 1)}-${doisDigitos(dia.getDate())}`
}

export function erroDaVolta(volta: string, agora = new Date()): string | null {
  if (volta === "" || volta < diaISO(1, agora)) return "Escolha um dia a partir de amanhã."
  if (volta > diaISO(DIAS_DE_FERIAS_MAX, agora)) return "Escolha um dia nos próximos seis meses."
  return null
}
