/**
 * Decisões de destino do /auth/callback, puras para poderem ser travadas por
 * teste sem runtime Next. A regra que elas guardam:
 *
 *   - falha no link que veio da TELA DE CONFIRMAÇÃO (next=/auth/confirmar-email)
 *     devolve a pessoa ao painel expirado da prancha 37, com contador e envio
 *     novo — não ao beco sem saída do callback-error;
 *   - falha de qualquer outro link (Google, recuperação) vai ao callback-error
 *     sem detalhe sensível (R06);
 *   - sucesso no link de confirmação entrega "/" — quem resolve o destino é o
 *     proxy, com a sessão recém-trocada; o callback não escolhe rota de membro.
 *
 * O `next` aqui já passou por sanitizeNext: só rota interna, nunca absoluta.
 */

import { sanitizeAppReturn } from "../../../lib/security/sanitize-next"

export const CONFIRM_EMAIL_PATH = "/auth/confirmar-email"

// A porta do app tem onde mostrar a falha do provedor: ela volta para a própria
// tela, com uma mensagem fixa, em vez do beco do callback-error da web.
const APP_ENTRY_PREFIX = "/app/"

export function callbackFailureTarget(sanitizedNext: string): string {
  if (sanitizedNext === CONFIRM_EMAIL_PATH) return `${CONFIRM_EMAIL_PATH}?estado=expirado`
  const atual = new URL(sanitizedNext, "https://bivaque.example.invalid")
  // Qualquer destino do app volta para a porta, que é a única tela que mostra a
  // mensagem fixa do provedor. O Início e as demais telas não leem o parâmetro.
  if (atual.pathname === "/app" || atual.pathname.startsWith(APP_ENTRY_PREFIX)) {
    const retorno =
      atual.pathname === "/app/entrar"
        ? sanitizeAppReturn(atual.searchParams.get("redirect"))
        : null
    const busca = new URLSearchParams({ erro: "provedor" })
    if (retorno) busca.set("redirect", retorno)
    return `/app/entrar?${busca}`
  }
  return "/auth/callback-error"
}

export function callbackSuccessTarget(sanitizedNext: string): string {
  return sanitizedNext === CONFIRM_EMAIL_PATH ? "/" : sanitizedNext
}

/**
 * O marcador `consent` chega dentro do link de confirmação — URL assinada e
 * emitida pelo próprio GoTrue no envio, não cookie que o cliente escreve. Ele
 * diz apenas "esta conta nasceu de um cadastro que aceitou os textos na versão
 * corrente"; as versões gravadas são as constantes do servidor.
 */
export function shouldRecordSignupConsent(
  consentParam: string | null,
  currentVersion: number,
): boolean {
  return consentParam !== null && consentParam === String(currentVersion)
}

/**
 * Hotfix de 22/10/2026: a conta criada pelo Google não passa pelo formulário de
 * cadastro, onde fica a linha do aceite, e sem aceite gravado a entrada recusa a
 * conferência do CPF. A conta que nunca aceitou nada vai, uma vez, à tela de
 * aceite (o passo "Aceite" do protótipo). Quem já aceitou qualquer versão segue:
 * o aceite não reaparece (ADR-20260907-consentimento-no-cadastro).
 */
export const CONSENT_STEP_PATH = "/consent"

// A entrada do app faz o próprio aceite; o callback do Google não desvia para
// a tela de consentimento da web quando o destino é ela.
// (APP_ENTRY_PREFIX é declarado acima, junto do destino da falha.)

// Destinos que não podem ser desviados: o convite de prestador tem fluxo
// próprio, fora da entrada de membro; a recuperação de senha precisa chegar a
// /nova-senha, porque o código do link já foi consumido na troca.
const OUTSIDE_MEMBER_ENTRY = ["/prestador-convite/", "/nova-senha"]

export function consentStepTarget(
  hasAnyAcceptance: boolean,
  sanitizedNext = "/onboarding",
): string | null {
  if (hasAnyAcceptance) return null
  // O app tem a própria etapa de aceite: ela grava o consentimento pela rota
  // da entrada, com o autor vindo da sessão. Desviar para o /consent da web
  // tiraria a pessoa do fluxo do app no meio do OAuth.
  const { pathname } = new URL(sanitizedNext, "https://bivaque.example.invalid")
  if (pathname.startsWith(APP_ENTRY_PREFIX)) return null
  if (OUTSIDE_MEMBER_ENTRY.some((prefix) => pathname.startsWith(prefix))) return null
  return CONSENT_STEP_PATH
}
