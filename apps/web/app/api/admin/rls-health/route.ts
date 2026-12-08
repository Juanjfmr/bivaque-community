// requireOperatorId exige aal2 antes de is_current_user_operator (RPC de serviço).
import { requireOperatorId } from "../../../../lib/admin/operator"
import { exigirSessao, responder } from "../../../../lib/app-api/rota-do-app"
import { log } from "../../../../lib/logger"
import { classifyRlsProbe, runRlsProbe } from "../../../../lib/rls-probe"
import { createServerClient } from "../../../../lib/supabase/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * RLS health probe, operator-only.
 *
 * Replaces the "RLS e privacidade" line of the runbook §9 daily health check.
 * Up to 2026-08-09 the guarantee was "paridade de migration" (`test:db` local
 * on CI). The probe adds a live check against production, executed as a
 * common user (never `service_role`): the same boundary a real member would
 * cross, walked by the operator on every business day.
 *
 * The response carries only the probe status, the seven booleans, and the
 * timestamp. No row contents, no CPF, no payload, no token. The logger
 * receives only the status and ids — never `checks` with detail.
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

  const result = await runRlsProbe()

  log.info("rls health probe", {
    status: result.status,
    checked_at: result.checked_at,
    operatorId: userId,
    // Deliberately omit `result.checks` here: the detail strings are safe
    // but log volume scales with run frequency. Operators get the full picture
    // in the response.
  })

  return responder(request, result, 200)
}

// Re-exporting the classifier keeps the typed route surface self-contained for
// tests that only need to assert on the shape without importing the lib.
export { classifyRlsProbe }
