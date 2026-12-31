import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"

export type CidadeDaSessao = Readonly<{ id: string; nome: string; uf?: string }>

/**
 * A cidade atual de quem está na sessão, ou `null` para quem ainda não tem
 * vínculo. A leitura é sempre pelo vínculo `kind = 'current'`: quem está em
 * transferência tem duas linhas (a atual e a que está deixando) e a leitura sem
 * o filtro cai na cidade errada — o mesmo recorte que
 * `apps/web/app/(shell)/layout.tsx` usa. Erro de leitura sobe: quem chama
 * decide entre 503 e seguir.
 */
export async function cidadeDaSessao(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<CidadeDaSessao | null> {
  const { data, error } = await client
    .from("locality_memberships")
    .select("locality_id, localities(city_name,state_code)")
    .eq("user_id", userId)
    .eq("kind", "current")
    .order("joined_at", { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (data === null) return null
  const uf = data.localities?.state_code
  return { id: data.locality_id, nome: data.localities?.city_name ?? "", ...(uf ? { uf } : {}) }
}
