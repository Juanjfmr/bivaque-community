import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { log } from "../logger"
import type { AlvosDosLembretes } from "./lembretes"

/** Os nomes que os lembretes citam, pela RLS da sessão. Falha vira frase sem nome, nunca erro. */
export async function lerAlvosDosLembretes(
  client: SupabaseClient<Database>,
  ids: Readonly<{ negocios: readonly string[]; anuncios: readonly string[] }>,
): Promise<AlvosDosLembretes> {
  const [negocios, anuncios] = await Promise.all([
    ids.negocios.length === 0
      ? null
      : client
          .from("provider_profiles")
          .select("id,display_name")
          .in("id", ids.negocios)
          .eq("is_deleted", false),
    ids.anuncios.length === 0
      ? null
      : client.from("listings").select("id,title,price_cents").in("id", ids.anuncios),
  ])
  for (const lidos of [negocios, anuncios]) {
    if (lidos?.error) {
      log.error("app avisos: reminder targets unreadable", { error: lidos.error.message })
    }
  }
  return {
    negocios: new Map((negocios?.data ?? []).map((linha) => [linha.id, linha.display_name])),
    anuncios: new Map(
      (anuncios?.data ?? []).map((linha) => [
        linha.id,
        { titulo: linha.title, doacao: linha.price_cents === 0 },
      ]),
    ),
  }
}
