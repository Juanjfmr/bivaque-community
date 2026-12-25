"use server"

import { revalidatePath } from "next/cache"
import { requireOperatorId } from "../../../../lib/admin/operator"
import { createServerClient as createServiceClient } from "../../../../lib/supabase/server"

// RECON-030 — R39: a curadoria decide a sugestão. Nada aqui publica sozinho:
// a função de banco registra a versão publicada anterior em
// guide_article_revisions, aplica ou rejeita, e a revalidação invalida o cache
// do artigo para que a versão vigente apareça (inclusive para quem salvou).
export interface CorrectionDecisionState {
  status: "idle" | "ok" | "error" | "forbidden"
  message: string
}

async function callDecisionRpc(
  name: "apply_guide_correction" | "reject_guide_correction",
  args: Record<string, unknown>,
): Promise<{ error: { message: string } | null }> {
  const serviceClient = createServiceClient()
  const rpc = serviceClient.rpc as unknown as (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>
  const { error } = await rpc.call(serviceClient, name, args)
  return { error }
}

function mapDecisionError(message: string): CorrectionDecisionState {
  if (message.includes("only operators")) {
    return { status: "forbidden", message: "Sua conta não tem permissão de curadoria." }
  }
  if (message.includes("already decided")) {
    return { status: "error", message: "Esta sugestão já foi decidida." }
  }
  if (message.includes("justification")) {
    return { status: "error", message: "Informe a justificativa da rejeição." }
  }
  if (message.includes("not found")) {
    return { status: "error", message: "Sugestão não encontrada." }
  }
  return { status: "error", message: "Não foi possível registrar a decisão. Tente novamente." }
}

async function revoke(entryId: string): Promise<void> {
  revalidatePath("/painel", "layout")
  if (entryId.length > 0) {
    revalidatePath(`/guide/${entryId}`)
    revalidatePath(`/guide/${entryId}/correcao`)
  }
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value.trim() : ""
}

export async function applyCorrectionAction(
  _previous: CorrectionDecisionState,
  formData: FormData,
): Promise<CorrectionDecisionState> {
  const requestId = text(formData, "requestId")
  const entryId = text(formData, "entryId")
  if (requestId.length === 0) {
    return { status: "error", message: "Sugestão inválida." }
  }

  const userId = await requireOperatorId(createServiceClient())
  if (!userId) {
    return { status: "forbidden", message: "Confirme seu acesso ao painel para continuar." }
  }

  const note = text(formData, "note")
  const sectionBody = text(formData, "sectionBody")
  const summary = text(formData, "summary")
  if (sectionBody.length === 0 && summary.length === 0) {
    return { status: "error", message: "Preencha o texto que será publicado." }
  }

  const { error } = await callDecisionRpc("apply_guide_correction", {
    p_request_id: requestId,
    p_operator_user_id: userId,
    p_note: note.length > 0 ? note : null,
    p_section_title: text(formData, "sectionTitle") || null,
    p_section_body: sectionBody.length > 0 ? sectionBody : null,
    p_summary: summary.length > 0 ? summary : null,
  })

  if (error) {
    return mapDecisionError(error.message)
  }

  await revoke(entryId)
  return {
    status: "ok",
    message: "Correção aplicada e publicada. A versão anterior ficou registrada.",
  }
}

export async function rejectCorrectionAction(
  _previous: CorrectionDecisionState,
  formData: FormData,
): Promise<CorrectionDecisionState> {
  const requestId = text(formData, "requestId")
  const entryId = text(formData, "entryId")
  if (requestId.length === 0) {
    return { status: "error", message: "Sugestão inválida." }
  }

  const note = text(formData, "note")
  if (note.length === 0) {
    return { status: "error", message: "Informe a justificativa da rejeição." }
  }

  const userId = await requireOperatorId(createServiceClient())
  if (!userId) {
    return { status: "forbidden", message: "Confirme seu acesso ao painel para continuar." }
  }

  const { error } = await callDecisionRpc("reject_guide_correction", {
    p_request_id: requestId,
    p_operator_user_id: userId,
    p_note: note,
  })

  if (error) {
    return mapDecisionError(error.message)
  }

  await revoke(entryId)
  return {
    status: "ok",
    message: "Sugestão rejeitada com justificativa. O solicitante verá a decisão.",
  }
}
