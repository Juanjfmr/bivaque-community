import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"

export type LocaisDosEventos = Readonly<{
  /** Local por id de evento; ausente ou `null` quando a sessão não pode ver. */
  locais: ReadonlyMap<string, string | null>
  nivel: number
}>

/**
 * O local (`events.venue`) não é legível pela coluna: vem de `read_event_venues`,
 * que só devolve para quem organiza ou para o nível 2. Sem ids ninguém pergunta
 * ao banco; falha da RPC ou nível fora de 0/1/2 é erro, não `null`.
 */
export async function lerLocaisDosEventos(
  client: SupabaseClient<Database>,
  ids: readonly string[],
): Promise<LocaisDosEventos> {
  if (ids.length === 0) return { locais: new Map(), nivel: 0 }
  const [locais, nivel] = await Promise.all([
    client.rpc("read_event_venues", { p_event_ids: [...ids] }),
    client.rpc("my_access_level"),
  ])
  if (locais.error || nivel.error) throw locais.error ?? nivel.error
  if (![0, 1, 2].includes(nivel.data)) throw new Error("nivel invalido")
  const porId = new Map<string, string | null>()
  for (const linha of locais.data ?? []) porId.set(linha.event_id, linha.venue)
  return { locais: porId, nivel: nivel.data }
}
