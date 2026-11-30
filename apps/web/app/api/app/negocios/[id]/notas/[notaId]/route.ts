import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  opcoesDoApp,
  responder,
} from "../../../../../../../lib/app-api/rota-do-app"
import { ehUuid } from "../../../../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Contexto = { params: Promise<{ id: string; notaId: string }> }

// V1-003 — o autor apaga a própria nota. A RLS só deixa a linha do autor aparecer para o
// DELETE: nota de outra pessoa ou inexistente volta sem linha e vira 404, nunca 200. Se a
// linha sumiu porque a conta está suspensa ou com exclusão pedida (veto de escrita), a
// resposta é 403 e não "não encontrada" — a RPC de autoverificação separa os dois casos.

export async function DELETE(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id, notaId } = await params
  if (!ehUuid(id) || !ehUuid(notaId))
    return responder(request, { erro: "nota-nao-encontrada" }, 404)

  const client = auth.sessao.cliente
  try {
    const { data, error } = await client
      .from("provider_neighbor_notes")
      .delete()
      .eq("id", notaId)
      .eq("provider_id", id)
      .select("id")
      .maybeSingle()
    if (error) throw error
    if (data !== null) return responder(request, { removida: notaId }, 200)
    const pode = await client.rpc("can_account_write_content")
    if (pode.error) throw pode.error
    if (pode.data === false)
      return responder(
        request,
        { erro: "recusado", mensagem: "Sua conta não pode apagar notas agora." },
        403,
      )
    return responder(request, { erro: "nota-nao-encontrada" }, 404)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
