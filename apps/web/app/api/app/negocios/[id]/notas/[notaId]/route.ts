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

// V1-003 — o autor apaga a própria nota pela RPC `delete_my_provider_neighbor_note`
// (SECURITY DEFINER, identidade só do JWT). `false` cobre nota de outra pessoa, inexistente,
// ocultada pelo operador ou já apagada, tudo igual: 404, nunca 200 e sem oráculo. Conta
// suspensa ou com exclusão pedida recebe 42501 da própria RPC e vira 403, não "não encontrada".

export async function DELETE(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id, notaId } = await params
  if (!ehUuid(id) || !ehUuid(notaId))
    return responder(request, { erro: "nota-nao-encontrada" }, 404)

  try {
    const { data, error } = await auth.sessao.cliente.rpc("delete_my_provider_neighbor_note", {
      p_id: notaId,
    })
    if (error) {
      if (error.code === "42501")
        return responder(
          request,
          { erro: "recusado", mensagem: "Sua conta não pode apagar notas agora." },
          403,
        )
      throw error
    }
    if (data === true) return responder(request, { removida: notaId }, 200)
    return responder(request, { erro: "nota-nao-encontrada" }, 404)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
