import type { createServerClient } from "../../../lib/supabase/server"

const LIMITE = 200

/** Verificações `pending` sem documento: nada a decidir ainda. `null` = falha de leitura. */
export async function cadastrosEmAnalise(client: ReturnType<typeof createServerClient>) {
  const [fila, docs] = await Promise.all([
    client
      .rpc("list_verification_queue", undefined, { count: "exact" })
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(LIMITE),
    client.rpc("list_verification_documents"),
  ])
  if (fila.error || docs.error) return null
  const comDocumento = new Set((docs.data ?? []).map((d) => d.user_id))
  const linhas = fila.data ?? []
  const itens = linhas.filter((l) => !comDocumento.has(l.user_id))
  return {
    total: (fila.count ?? linhas.length) - (linhas.length - itens.length),
    itens: itens.map((l) => ({ userId: l.user_id, nome: l.display_name, desde: l.created_at })),
  }
}
