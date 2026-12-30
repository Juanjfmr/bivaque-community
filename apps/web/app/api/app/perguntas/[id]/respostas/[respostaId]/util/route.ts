import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  opcoesDoApp,
  responder,
} from "../../../../../../../../lib/app-api/rota-do-app"
import { log } from "../../../../../../../../lib/logger"
import { ehUuid, interpretarErroDoBanco } from "../../../../../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Context = { params: Promise<{ id: string; respostaId: string }> }

/**
 * "Útil" na resposta (F04 R16, decisão 0003). A autoria da marca é a da sessão e
 * a policy decide quem pode; a rota devolve só o estado gravado, nunca quem marcou.
 */
async function mudar(
  request: NextRequest,
  { params }: Context,
  marcar: boolean,
): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id, respostaId } = await params
  if (!ehUuid(id) || !ehUuid(respostaId)) {
    return responder(request, { erro: "resposta-nao-encontrada" }, 404)
  }
  const userId = auth.sessao.usuario.id
  try {
    const client = auth.sessao.cliente
    if (marcar) {
      const visivel = await client
        .from("recommendation_replies")
        .select("id")
        .eq("id", respostaId)
        .eq("request_id", id)
        .maybeSingle()
      if (visivel.error) throw visivel.error
      if (!visivel.data) return responder(request, { erro: "resposta-nao-encontrada" }, 404)
    }
    // Tirar a própria marca é sempre permitido, mesmo de resposta que saiu do ar.
    const { error } = marcar
      ? await client
          .from("recommendation_reply_useful")
          .insert({ user_id: userId, reply_id: respostaId })
      : await client.from("recommendation_reply_useful").delete().eq("reply_id", respostaId)
    // Marcar duas vezes é o mesmo estado, não um erro.
    if (error && error.code !== "23505") {
      const falha = interpretarErroDoBanco(error.code, {
        recusado: "Sua conta não pode marcar esta resposta como útil.",
        dados: "Não foi possível marcar esta resposta.",
      })
      if (falha.status !== 503) return responder(request, falha.corpo, falha.status)
      throw error
    }
    return responder(request, { util: marcar }, 200)
  } catch (error) {
    log.error("app pergunta: useful failed", {
      error: error instanceof Error ? error.message : "unknown",
      userId,
    })
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function PUT(request: NextRequest, context: Context): Promise<NextResponse> {
  return mudar(request, context, true)
}

export function DELETE(request: NextRequest, context: Context): Promise<NextResponse> {
  return mudar(request, context, false)
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
