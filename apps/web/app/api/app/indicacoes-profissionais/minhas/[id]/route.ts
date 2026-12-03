import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  opcoesDoApp,
  responder,
} from "../../../../../../lib/app-api/rota-do-app"
import { ehUuid } from "../../../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Contexto = { params: Promise<{ id: string }> }

// V1-004 — quem indicou retira a própria pendência (a linha some, com o telefone de terceiro).
// A RPC só apaga pendência da própria pessoa; `false` cobre indicação de outra pessoa,
// inexistente, já aceita ou expirada: tudo 404, sem oráculo.

export async function DELETE(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "indicacao-nao-encontrada" }, 404)
  try {
    const { data, error } = await auth.sessao.cliente.rpc("withdraw_professional_indication", {
      p_id: id,
    })
    if (error) throw error
    if (data === true) return responder(request, { retirada: id }, 200)
    return responder(request, { erro: "indicacao-nao-encontrada" }, 404)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
