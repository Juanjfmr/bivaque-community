"use server"

import type { Route } from "next"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { requireOperatorId, UUID_RE } from "../../../../lib/admin/operator"
import { createServerClient } from "../../../../lib/supabase/server"

export async function responderChamado(
  id: string,
  _anterior: string,
  form: FormData,
): Promise<string> {
  try {
    const client = createServerClient()
    const operador = await requireOperatorId(client)
    if (!operador) return "Sua conta não tem permissão para responder este chamado."

    const resposta = String(form.get("resposta") ?? "").trim()
    if (
      !UUID_RE.test(id) ||
      resposta.length < 1 ||
      resposta.length > 4000 ||
      form.get("confirmar") !== "sim"
    ) {
      return "Escreva a resposta e marque a confirmação antes de enviar."
    }
    const { data, error } = await client.rpc("operator_answer_support_ticket", {
      p_operator_id: operador,
      p_ticket_id: id,
      p_reply: resposta,
    })
    if (error) {
      if (error.code === "42501") return "Sua conta não tem permissão para responder este chamado."
      if (error.code === "55000") return "Este chamado já foi respondido. Atualize a página."
      if (error.code === "P0005")
        return "Os dados deste chamado foram apagados pelo prazo de guarda."
      if (error.code === "P0002") return "Chamado não encontrado."
      if (error.code === "22023") return "A resposta precisa ter de 1 a 4000 caracteres."
      return "Não foi possível registrar a resposta agora. Tente novamente."
    }
    if (!data) return "Não foi possível registrar a resposta agora. Tente novamente."
  } catch {
    return "Não foi possível registrar a resposta agora. Tente novamente."
  }

  revalidatePath("/support-tickets")
  redirect(`/support-tickets/${id}?resposta=registrada` as Route)
}
