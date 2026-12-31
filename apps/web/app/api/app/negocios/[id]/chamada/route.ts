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

/**
 * A pessoa chamou o negócio (POST) ou respondeu "Não deu" (DELETE). O banco
 * guarda só a última chamada da própria sessão, para o lembrete "Deu certo?"
 * (F09 R14); o negócio não fica sabendo de nenhuma das duas.
 */
async function alterar(
  request: NextRequest,
  { params }: Contexto,
  funcao: "register_provider_call" | "dismiss_provider_call",
): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
  try {
    const { data, error } = await auth.sessao.cliente.rpc(funcao, { p_provider_id: id })
    if (error?.code === "P0002") return responder(request, { erro: "negocio-nao-encontrado" }, 404)
    if (error?.code === "42501") return responder(request, { erro: "recusado" }, 403)
    if (error) throw error
    return responder(request, { chamou: data === true }, 200)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function POST(request: NextRequest, contexto: Contexto): Promise<NextResponse> {
  return alterar(request, contexto, "register_provider_call")
}

export function DELETE(request: NextRequest, contexto: Contexto): Promise<NextResponse> {
  return alterar(request, contexto, "dismiss_provider_call")
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
