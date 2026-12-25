"use server"

import { revalidatePath } from "next/cache"
import { requireOperatorId } from "../../../../lib/admin/operator"
import { decisionToAction } from "../../../../lib/admin/report-targets"
import { applyReportDecision, type ResolveResult } from "../../../../lib/reports/operator-decision"
import { createServerClient } from "../../../../lib/supabase/server"

export async function resolveReport(
  reportId: string,
  decision: string,
  justificativa: string,
): Promise<ResolveResult> {
  const client = createServerClient()
  const operatorId = await requireOperatorId(client)
  if (!operatorId) return { ok: false, error: "forbidden" }
  const result = await applyReportDecision(
    client,
    operatorId,
    reportId,
    decisionToAction(decision),
    justificativa,
  )
  if (result.ok) {
    revalidatePath("/painel", "layout")
  }
  return result
}
