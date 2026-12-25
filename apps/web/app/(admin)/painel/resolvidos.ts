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

export const RESOLVIDOS_POR_PAGINA = 20

/** Decisões, da mais nova para a mais antiga, com quem decidiu. `null` = falha de leitura. */
export async function resolvidosRecentes(
  client: ReturnType<typeof createServerClient>,
  pagina = 1,
) {
  const antes = (pagina - 1) * RESOLVIDOS_POR_PAGINA
  const { data, error } = await client
    .from("operator_actions")
    .select("id, actor_id, action, target_type, target_id, created_at")
    .not("action", "like", "member.%")
    .not("action", "in", "(document_opened,document_purge_requested)")
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    // Uma linha a mais só para saber se existe página seguinte.
    .range(antes, antes + RESOLVIDOS_POR_PAGINA)
  if (error) return null
  const linhas = (data ?? []).slice(0, RESOLVIDOS_POR_PAGINA)
  const quem = new Map(
    await Promise.all(
      [...new Set(linhas.flatMap((l) => l.actor_id ?? []))].map(async (id) => {
        const r = await client.auth.admin.getUserById(id)
        return [id, r.data?.user?.email ?? "indisponível"] as const
      }),
    ),
  )
  return {
    temMais: (data?.length ?? 0) > RESOLVIDOS_POR_PAGINA,
    itens: linhas.flatMap((row) => {
      const href = destinoDoRegistro(row.target_type, row.target_id, row.action)
      if (!href) return []
      return [
        {
          id: row.id,
          href,
          acao: ACOES[row.action] ?? row.action,
          quando: row.created_at,
          quem: row.actor_id ? (quem.get(row.actor_id) ?? "indisponível") : "sistema",
        },
      ]
    }),
  }
}
