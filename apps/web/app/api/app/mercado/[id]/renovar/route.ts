import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  opcoesDoApp,
  responder,
} from "../../../../../../lib/app-api/rota-do-app"
import { naListaAte, prazoRenovado } from "../../../../../../lib/listings/prazo"
import { log } from "../../../../../../lib/logger"
import { ehUuid, interpretarErroDoBanco } from "../../_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Context = { params: Promise<{ id: string }> }

// "Ainda tenho" / "Ainda não, renovar": quem anuncia confirma que o item continua com ele. Vencido
// ou perto do fim ganha 15 dias; no meio do prazo a data não muda e só fica registrado que a pessoa
// respondeu (`updated_at`, pelo gatilho da tabela). A situação não muda aqui.

export async function POST(request: NextRequest, { params }: Context): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "anuncio-nao-encontrado" }, 404)

  const client = auth.sessao.cliente
  const userId = auth.sessao.usuario.id
  try {
    const atual = await client
      .from("listings")
      .select("kind, status, created_at, available_until, moving_month")
      .eq("id", id)
      .eq("owner_user_id", userId)
      .eq("kind", "item")
      .maybeSingle()
    if (atual.error) throw atual.error
    if (atual.data === null) return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
    if (atual.data.status !== "active") {
      return responder(
        request,
        { erro: "estado-invalido", mensagem: "Reative o anúncio para ele voltar à lista." },
        409,
      )
    }
    const nova = prazoRenovado(atual.data)
    const escrita = await client
      .from("listings")
      .update({ available_until: nova ?? atual.data.available_until })
      .eq("id", id)
      .eq("owner_user_id", userId)
      .eq("status", "active")
      .select("id")
      .maybeSingle()
    if (escrita.error) {
      const falha = interpretarErroDoBanco(escrita.error.code, {
        recusado: "Sua conta não pode mudar este anúncio agora.",
        dados: "Revise os dados do anúncio.",
      })
      return responder(request, falha.corpo, falha.status)
    }
    // Zero linhas com o anúncio existindo é o veto da conta (RLS), não um sucesso.
    if (escrita.data === null) {
      return responder(
        request,
        { erro: "recusado", mensagem: "Sua conta não pode mudar este anúncio agora." },
        403,
      )
    }
    return responder(
      request,
      { naListaAte: nova ?? naListaAte(atual.data), renovado: nova !== null },
      200,
    )
  } catch (error) {
    log.error("app mercado: renew failed", {
      error: error instanceof Error ? error.message : "unknown",
      userId,
    })
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
