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

async function alterar(
  request: NextRequest,
  { params }: Contexto,
  salvar: boolean,
): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
  try {
    const client = auth.sessao.cliente
    const veto = await client.rpc("can_account_write_content")
    if (veto.error) throw veto.error
    if (veto.data !== true) return responder(request, { erro: "recusado" }, 403)
    const perfil = await client
      .from("provider_profiles")
      .select("id")
      .eq("id", id)
      .eq("is_deleted", false)
      .maybeSingle()
    if (perfil.error) throw perfil.error
    if (perfil.data === null) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
    if (salvar) {
      const { error } = await client.from("provider_favorites").insert({ provider_id: id })
      if (error && error.code !== "23505") throw error
    } else {
      const { error } = await client
        .from("provider_favorites")
        .delete()
        .eq("provider_id", id)
        .eq("user_id", auth.sessao.usuario.id)
      if (error) throw error
    }
    return responder(request, { salvo: salvar }, 200)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export async function POST(request: NextRequest, contexto: Contexto): Promise<NextResponse> {
  return alterar(request, contexto, true)
}

export async function DELETE(request: NextRequest, contexto: Contexto): Promise<NextResponse> {
  return alterar(request, contexto, false)
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
