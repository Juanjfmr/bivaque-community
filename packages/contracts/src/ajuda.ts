import { detectCpf } from "@bivaque/domain"
import { z } from "zod"

/**
 * Assuntos oferecidos no pedido de ajuda (decisão do dono, 23/12/2026).
 * Os assuntos antigos (comunidade, anuncios) continuam no enum do banco para
 * as linhas já gravadas; o pedido novo usa os cinco do protótipo.
 */
export const ASSUNTOS_DE_AJUDA = ["entrar", "defeito", "seguranca", "conta", "outro"] as const
export type AssuntoDeAjuda = (typeof ASSUNTOS_DE_AJUDA)[number]

export const AJUDA_TEXTO_MINIMO = 10
export const AJUDA_TEXTO_MAXIMO = 1000
export const AJUDA_CONTATO_MAXIMO = 90

/**
 * Corpo estrito do POST /api/app/ajuda. `contato` só vale para quem está sem
 * conta; a rota recusa quando vem junto de uma sessão. `chave` é a chave de
 * envio (idempotência).
 */
export const PedidoDeAjudaSchema = z
  .strictObject({
    assunto: z.enum(ASSUNTOS_DE_AJUDA),
    texto: z.string().trim().min(AJUDA_TEXTO_MINIMO).max(AJUDA_TEXTO_MAXIMO),
    contato: z.string().trim().min(3).max(AJUDA_CONTATO_MAXIMO).optional(),
    chave: z.string().uuid(),
  })
  .readonly()

export type PedidoDeAjuda = z.infer<typeof PedidoDeAjudaSchema>

export type ContatoDeAjuda = Readonly<{
  /** Como foi digitado (apenas espaços das pontas removidos). */
  informado: string
  tipo: "email" | "telefone"
  /** E-mail em minúsculas ou só os dígitos do telefone (sem o 55 do país). */
  normalizado: string
}>

const LOCAL_DE_EMAIL = /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*$/
const DOMINIO_DE_EMAIL =
  /^([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])$/

/**
 * O endereço que o adaptador de e-mail do outbox consegue enviar: mesma regra
 * do contrato e do SQL (`private.support_contact_normalized`). Devolve em
 * minúsculas ou null; não apara espaços (quem chama já normalizou ou o valor
 * veio do banco).
 */
export function normalizarEmailDeEnvio(pEmail: string): string | null {
  if (pEmail.length > 254) return null
  const arroba = pEmail.indexOf("@")
  if (arroba <= 0 || arroba !== pEmail.lastIndexOf("@")) return null
  const local = pEmail.slice(0, arroba)
  const dominio = pEmail.slice(arroba + 1)
  if (local.length > 64 || !LOCAL_DE_EMAIL.test(local)) return null
  if (!DOMINIO_DE_EMAIL.test(dominio)) return null
  return pEmail.toLowerCase()
}

/**
 * Valida e normaliza o contato do pedido sem conta, com a mesma regra do
 * banco (`private.support_contact_normalized`): e-mail que o adaptador do
 * outbox envia ou telefone com DDD (10 ou 11 dígitos, com o 55 do país aceito
 * na frente). CPF reconhecido por `detectCpf` é recusado, inclusive dentro do
 * e-mail.
 */
export function normalizarContatoDeAjuda(pContato: string): ContatoDeAjuda | null {
  const informado = pContato.trim()
  if (informado.length < 3 || informado.length > AJUDA_CONTATO_MAXIMO) return null
  if (detectCpf(informado)) return null
  const email = normalizarEmailDeEnvio(informado)
  if (email !== null) {
    return { informado, tipo: "email", normalizado: email }
  }
  if (/^[0-9()+\s-]+$/.test(informado)) {
    const digitos = informado.replace(/\D/g, "")
    // Fixo (2 a 5) ou celular (9). CPF já foi recusado acima.
    const telefone = /^(?:55)?([1-9]{2}(?:[2-5]\d{7}|9\d{8}))$/.exec(digitos)?.[1]
    if (telefone !== undefined) return { informado, tipo: "telefone", normalizado: telefone }
  }
  return null
}
