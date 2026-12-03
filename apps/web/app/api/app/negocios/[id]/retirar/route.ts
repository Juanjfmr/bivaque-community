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

// V1-004 — "Retirar minha ficha": a conta que aceitou a indicação retira a ficha indicada.
//
// POST chama `withdraw_my_indicated_business` (identidade só do JWT): o banco apaga nome e telefone
// da ficha e guarda só o sha256 do telefone, para o mesmo número não ser indicado de novo. Quem não
// aceitou a ficha (membro da cidade, quem indicou, outra cidade), ficha inexistente e ficha já
// retirada recebem o MESMO 404: a rota não revela de quem é a ficha.

export async function POST(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
  try {
    const { data, error } = await auth.sessao.cliente.rpc("withdraw_my_indicated_business", {
      p_business_id: id,
    })
    if (error) throw error
    if (data === true) return responder(request, { retirada: id }, 200)
    return responder(request, { erro: "negocio-nao-encontrado" }, 404)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
