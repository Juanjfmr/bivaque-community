import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { log } from "../logger"

/** O negócio é de quem mora na vila, ou só entrega nela. */
export type VinculoComAVila = "mora" | "entrega"
export type MarcasDaVila = ReadonlyMap<string, VinculoComAVila>

/**
 * As marcas que a sessão pode ler. Quem decide é a RLS de `provider_village_marks`: só
 * recebe linha quem tem a vila como bairro no perfil (decisão 0005). Para os outros o mapa
 * é vazio e a resposta da API não leva campo nenhum sobre a vila. É apoio: a falha vira
 * ausência, sem derrubar a tela.
 */
export async function marcasDaVila(
  client: SupabaseClient<Database>,
  ids?: readonly string[],
): Promise<MarcasDaVila> {
  if (ids?.length === 0) return new Map()
  try {
    const consulta = client.from("provider_village_marks").select("provider_id,relation")
    const { data, error } = await (ids === undefined
      ? consulta
      : consulta.in("provider_id", [...ids]))
    if (error) throw error
    return new Map(
      (data ?? []).map((linha) => [
        linha.provider_id,
        linha.relation === "lives" ? "mora" : "entrega",
      ]),
    )
  } catch {
    log.error("app_negocios_village_failed")
    return new Map()
  }
}

/** O campo `vila` só existe na resposta de quem pode ler a marca. */
export function campoDaVila(marcas: MarcasDaVila, id: string | null): { vila?: VinculoComAVila } {
  const vila = id === null ? undefined : marcas.get(id)
  return vila === undefined ? {} : { vila }
}
