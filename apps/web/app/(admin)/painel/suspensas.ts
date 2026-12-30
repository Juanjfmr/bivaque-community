import type { createServerClient } from "../../../lib/supabase/server"

/** Contas bloqueadas agora. `null` = falha de leitura, nunca lista vazia. */
export async function contasSuspensas(client: ReturnType<typeof createServerClient>) {
  const { data, error } = await client
    .from("profile_suspensions")
    .select("user_id, expires_at")
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .order("updated_at", { ascending: false })
    .limit(100)
  if (error) return null
  const ids = (data ?? []).map((l) => l.user_id)
  const perfis = ids.length
    ? await client.from("profiles").select("user_id, display_name").in("user_id", ids)
    : { data: [], error: null }
  if (perfis.error) return null
  const nomes = new Map((perfis.data ?? []).map((p) => [p.user_id, p.display_name]))
  return (data ?? []).map((l) => ({
    userId: l.user_id,
    nome: nomes.get(l.user_id) ?? "Sem nome",
    ate: l.expires_at,
  }))
}
