import type { ConvitePendente } from "@/lib/dados/voce"
import { dataPorExtenso } from "./formato"

/** A mesma régua simples da rota: um endereço com @ e domínio. */
export function emailDeConviteValido(valor: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor.trim())
}

export const AVISO_DO_CONVITE =
  "O familiar recebe por e-mail uma chave para entrar com esse mesmo endereço. Você não precisa mandar nada. O convite vale por 7 dias."

export function textoDoVinculo(vinculoAceito: boolean): string {
  return vinculoAceito
    ? "Sua conta tem um vínculo familiar aceito."
    : "Nenhum vínculo familiar aceito ainda."
}

export function textoDeQuemConvida(podeConvidar: boolean): string {
  return podeConvidar
    ? "Você pode convidar familiares por e-mail."
    : "Esta conta não pode enviar convites de família."
}

export function rotuloDoConvite(convite: Pick<ConvitePendente, "emailMascarado">): string {
  return convite.emailMascarado ?? "Convite por e-mail"
}

export function conviteVencido(expiraEm: string, agora: number = Date.now()): boolean {
  const instante = Date.parse(expiraEm)
  return Number.isFinite(instante) && instante <= agora
}

export function textoDaValidade(expiraEm: string, agora: number = Date.now()): string {
  if (conviteVencido(expiraEm, agora)) return "Convite vencido"
  const data = dataPorExtenso(expiraEm)
  return data === null ? "Convite válido por 7 dias" : `Válido até ${data}`
}
