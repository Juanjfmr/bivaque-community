"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { requireOperatorId, UUID_RE } from "../../../../lib/admin/operator"
import { camposDaSugestao } from "../../../../lib/providers/sugestoes-negocio"
import { createServerClient } from "../../../../lib/supabase/server"

export async function decidirSugestao(
  id: string,
  _anterior: string,
  form: FormData,
): Promise<string> {
  try {
    const client = createServerClient()
    const operador = await requireOperatorId(client)
    if (!operador) return "Sua conta não tem permissão para decidir esta sugestão."

    const decisao = form.get("decisao")
    if (
      !UUID_RE.test(id) ||
      (decisao !== "publish" && decisao !== "reject") ||
      form.get("confirmar") !== "sim"
    ) {
      return "Confira a decisão e tente novamente."
    }
    const validacao = decisao === "publish" ? camposDaSugestao(form) : null
    if (validacao && !validacao.ok) return validacao.mensagem
    const { data, error } = await client.rpc("operator_decide_provider_suggestion", {
      p_operator_id: operador,
      p_suggestion_id: id,
      p_decision: decisao,
      ...(validacao?.ok ? validacao.campos : {}),
    })
    if (error) return "Não foi possível registrar a decisão agora. Tente novamente."
    if (data !== true)
      return "Esta decisão não está disponível. Atualize a fila e confira a sugestão."
  } catch {
    return "Não foi possível registrar a decisão agora. Tente novamente."
  }

  revalidatePath("/operator-actions")
  redirect("/business-suggestions?decisao=registrada")
}
