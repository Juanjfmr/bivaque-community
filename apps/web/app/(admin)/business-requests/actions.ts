"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { requireOperatorId, UUID_RE } from "../../../lib/admin/operator"
import { createServerClient } from "../../../lib/supabase/server"

export async function decideBusinessRequest(requestId: string, _previous: string, form: FormData) {
  const decision = form.get("decision")
  try {
    const client = createServerClient()
    const operatorId = await requireOperatorId(client)
    if (!operatorId) return "Sua conta não tem permissão para decidir este pedido."

    if (
      !UUID_RE.test(requestId) ||
      (decision !== "verify" && decision !== "remove" && decision !== "close") ||
      (decision !== "verify" && form.get("confirmation") !== "confirmed")
    ) {
      return "Confira a decisão e tente novamente."
    }

    const { data, error } = await client.rpc("decide_provider_business_request", {
      p_operator_user_id: operatorId,
      p_request_id: requestId,
      p_decision: decision,
    })
    if (error) return "Não foi possível registrar a decisão agora. Tente novamente."
    if (data !== true) return "O pedido mudou ou essa decisão não está disponível. Atualize a fila."
  } catch {
    return "Não foi possível registrar a decisão agora. Tente novamente."
  }

  revalidatePath("/business-requests")
  revalidatePath("/operator-actions")
  const state = decision === "verify" ? "verifying" : "resolved"
  redirect(`/business-requests?estado=${state}&decisao=registrada`)
}
