import { scrubReportReason } from "@bivaque/domain"
import type { NextRequest } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../../../../../lib/app-api/rota-do-app"
import { clienteDeIndicacoes } from "../../../../../../../../lib/providers/app-indicacoes"
import { ehUuid } from "../../../../../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Contexto = { params: Promise<{ id: string; indicacaoId: string }> }

export async function POST(request: NextRequest, { params }: Contexto) {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id, indicacaoId } = await params
  if (!ehUuid(id) || !ehUuid(indicacaoId))
    return responder(request, { erro: "nota-nao-encontrada" }, 404)
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json"
  )
    return responder(request, { erro: "dados-invalidos" }, 400)
  const lido = await lerCorpoJson(request)
  if (!lido.ok) return responder(request, { erro: "dados-invalidos" }, lido.status)
  const motivo = lido.corpo["motivo"]
  if (
    typeof motivo !== "string" ||
    motivo.trim() === "" ||
    motivo.trim().length > 500 ||
    motivo.includes("\0")
  )
    return responder(request, { erro: "dados-invalidos" }, 400)

  try {
    const { data, error } = await clienteDeIndicacoes(auth.sessao.cliente).rpc(
      "report_provider_referral_note",
      {
        p_provider_id: id,
        p_referral_id: indicacaoId,
        p_reason: scrubReportReason(motivo.trim()),
      },
    )
    if (error?.code === "P0002") return responder(request, { erro: "nota-nao-encontrada" }, 404)
    if (error?.code === "42501") return responder(request, { erro: "recusado" }, 403)
    if (error?.code === "23505") return responder(request, { erro: "ja-denunciada" }, 409)
    if (error?.code === "22023" || error?.code === "23514")
      return responder(request, { erro: "dados-invalidos" }, 400)
    if (error || !data) throw error
    return responder(request, { denuncia: { id: data } }, 201)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest) {
  return opcoesDoApp(request)
}
