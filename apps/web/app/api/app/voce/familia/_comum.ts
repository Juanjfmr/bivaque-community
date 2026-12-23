import type { NextResponse } from "next/server"
import { respostaNivelDois } from "../../../../../lib/app-api/nivel-dois"
import { responder } from "../../../../../lib/app-api/rota-do-app"
import { FalhaDeConvite } from "../../../../../lib/convite/familia"

/**
 * A recusa de família vira status tipado (ADR-20261105 §3.1): 400 régua do
 * e-mail, 403 não é titular verificado, 409 teto de convites ativos, 404
 * convite que não existe ou não é desta pessoa, 429 limite de envio, 503 banco
 * fora ou limitador não configurado.
 *
 * O motivo vem do módulo compartilhado; o corpo carrega a frase fixa do módulo,
 * nunca a mensagem do Postgres: `banco` responde sem mensagem nenhuma.
 */
export function respostaDaFalhaDeConvite(request: Request, falha: unknown): NextResponse {
  if (!(falha instanceof FalhaDeConvite)) {
    return responder(request, { erro: "familia-indisponivel" }, 503)
  }
  switch (falha.motivo) {
    case "nivel-dois-necessario":
      return respostaNivelDois(request)
    case "email-invalido":
      return responder(request, { erro: "dados-invalidos", mensagem: falha.message }, 400)
    case "nao-titular":
      return responder(request, { erro: "nao-titular", mensagem: falha.message }, 403)
    case "teto-de-convites":
      return responder(request, { erro: "teto-de-convites", mensagem: falha.message }, 409)
    case "limite":
      return responder(request, { erro: "limite", mensagem: falha.message }, 429)
    case "limite-indisponivel":
      return responder(request, { erro: "limite-indisponivel" }, 503)
    case "convite-nao-encontrado":
      return responder(request, { erro: "nao-encontrado", mensagem: falha.message }, 404)
    default:
      return responder(request, { erro: "familia-indisponivel" }, 503)
  }
}
