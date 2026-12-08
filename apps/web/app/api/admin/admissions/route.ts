// requireOperatorId exige aal2 antes de is_current_user_operator (RPC de serviço).
import { requireOperatorId } from "../../../../lib/admin/operator"
import { exigirSessao, responder } from "../../../../lib/app-api/rota-do-app"
import { log } from "../../../../lib/logger"
import { createServerClient } from "../../../../lib/supabase/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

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

  const { data: queue, error: queueError } = await supabase.rpc("list_verification_queue")

  if (queueError) {
    log.error("admissions queue read failed", { error: queueError.message, userId })
    return responder(request, { error: "internal" }, 500)
  }

  return responder(request, { queue: queue ?? [] }, 200)
}
