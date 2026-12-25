import type { createServerClient } from "../../../lib/supabase/server"
import { ACOES } from "./rotulos"

const CASO: Record<string, string> = {
  verification_document: "document",
  report: "report",
  provider_suggestion: "business_suggestion",
  provider_business_request: "business_request",
  support_ticket: "support",
  guide_entry: "guide_entry",
  guide_correction: "guide_correction",
}

export function destinoDoRegistro(targetType: string, targetId: string, action: string) {
  if (targetType === "user") {
    return action.startsWith("suspension")
      ? `/painel/membros/${targetId}`
      : `/painel/verification/${targetId}`
  }
  const tipo = CASO[targetType]
  return tipo ? `/painel/${tipo}/${targetId}` : null
}

/** Últimas decisões, para rever um caso que já saiu da fila. `null` = falha de leitura. */
export async function resolvidosRecentes(client: ReturnType<typeof createServerClient>) {
  const { data, error } = await client
    .from("operator_actions")
    .select("id, action, target_type, target_id, created_at")
    .not("action", "like", "member.%")
    .not("action", "in", "(document_opened,document_purge_requested)")
    .order("created_at", { ascending: false })
    .limit(20)
  if (error) return null
  return (data ?? []).flatMap((row) => {
    const href = destinoDoRegistro(row.target_type, row.target_id, row.action)
    return href
      ? [{ id: row.id, href, acao: ACOES[row.action] ?? row.action, quando: row.created_at }]
      : []
  })
}
