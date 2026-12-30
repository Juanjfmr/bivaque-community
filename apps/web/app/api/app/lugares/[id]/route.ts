import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../../lib/app-api/rota-do-app"
import { cidadeDaSessao } from "../../../../../lib/locality/cidade-da-sessao"
import { log } from "../../../../../lib/logger"
import { ehUuid } from "../../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Context = { params: Promise<{ id: string }> }

/** A página de um lugar da lista oficial. De outra cidade responde 404, como se não existisse. */
export async function GET(request: NextRequest, { params }: Context): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "lugar-nao-encontrado" }, 404)
  try {
    const client = auth.sessao.cliente
    const cidade = await cidadeDaSessao(client, auth.sessao.usuario.id)
    if (cidade === null) return responder(request, { erro: "sem-cidade" }, 403)
    const { data, error } = await client
      .from("local_services")
      .select(
        "id,kind,name,service_type,specialties,neighborhood,address,phone,takes_sus,is_public,source,source_date",
      )
      .eq("id", id)
      .eq("locality_id", cidade.id)
      .maybeSingle()
    if (error) throw error
    if (data === null) return responder(request, { erro: "lugar-nao-encontrado" }, 404)
    return responder(request, { cidade: cidade.nome, lugar: data }, 200)
  } catch {
    log.error("app_local_service_read_failed")
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
