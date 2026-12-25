"use server"

import { revalidatePath } from "next/cache"
import { requireOperatorId, UUID_RE } from "../../../../lib/admin/operator"
import { createServerClient } from "../../../../lib/supabase/server"

/** Aprova ou recusa uma sugestão pendente do Guia. */
export async function decideGuideEntry(
  entryId: string,
  status: "approved" | "rejected",
  note: string,
): Promise<{ ok: boolean; error?: string }> {
  const client = createServerClient()
  const operatorId = await requireOperatorId(client)
  if (!operatorId) return { ok: false, error: "forbidden" }
  if (!UUID_RE.test(entryId) || (status !== "approved" && status !== "rejected")) {
    return { ok: false, error: "invalid-decision" }
  }
  const { error } = await client
    .from("arrival_guide_entries")
    .update({
      status,
      reviewed_by: operatorId,
      reviewed_at: new Date().toISOString(),
      review_note: note.trim() ? note.trim().slice(0, 500) : null,
    })
    .eq("id", entryId)
    .eq("status", "pending")
    .select("id")
    .single()
  if (error) return { ok: false, error: "not-found" }
  revalidatePath("/painel", "layout")
  return { ok: true }
}
