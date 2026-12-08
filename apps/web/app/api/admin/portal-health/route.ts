// requireOperatorId exige aal2 antes de is_current_user_operator (RPC de serviço).
import { requireOperatorId } from "../../../../lib/admin/operator"
import { exigirSessao, responder } from "../../../../lib/app-api/rota-do-app"
import { log } from "../../../../lib/logger"
import { probePortal } from "../../../../lib/portal"
import { createServerClient } from "../../../../lib/supabase/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Probe de saúde do Portal da Transparência, exclusivo do operador.
 *
 * Substitui o check diário manual do runbook §9 ("testar uma requisição com
 * a chave de produção localmente") por um endpoint autorizado. A chave nunca
 * sai do servidor: nem na resposta, nem em log — o operador recebe apenas um
 * enum de status e o horário da checagem.
 *
 * É autorizado de propósito (não público): um oráculo externo sobre a
 * validade da chave serviria a quem quer testá-la sem autorização.
 */
export async function GET(request: Request) {
  const session = await exigirSessao(request)
  if (!session.ok) return session.resposta
  const supabase = createServerClient()
  const userId = await requireOperatorId(supabase, {
    auth: session.sessao.cliente.auth,
    token:
      session.sessao.via === "bearer" ? request.headers.get("authorization")?.slice(7) : undefined,
  })
  if (!userId) return responder(request, { error: "forbidden" }, 403)

  const apiKey = process.env["PORTAL_DADOS_API_KEY"] ?? ""
  const status = await probePortal(apiKey)
  const checkedAt = new Date().toISOString()

  // Loga apenas o status e o horário — nunca a chave nem o corpo do Portal.
  log.info("portal health probe", { status, checkedAt, operatorId: userId })

  return responder(request, { status, checked_at: checkedAt }, 200)
}
