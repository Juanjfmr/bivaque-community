import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"

type Cliente = SupabaseClient<Database>

/** A primeira foto de cada ficha da página, com URL assinada curta. */
export async function primeirasFotos(
  client: Cliente,
  ids: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  const urls = new Map<string, string>()
  if (ids.length === 0) return urls
  const { data, error } = await client
    .from("provider_portfolio_photos")
    .select("provider_id,photo_path")
    .in("provider_id", [...ids])
    .order("position")
  if (error) throw error
  const primeira = new Map<string, string>()
  for (const linha of data ?? []) {
    if (!primeira.has(linha.provider_id)) primeira.set(linha.provider_id, linha.photo_path)
  }
  if (primeira.size === 0) return urls
  const assinadas = await client.storage
    .from("provider-photos")
    .createSignedUrls([...primeira.values()], 300)
  if (assinadas.error) throw assinadas.error
  const porCaminho = new Map(assinadas.data.map((item) => [item.path, item.signedUrl]))
  for (const [id, caminho] of primeira) {
    const url = porCaminho.get(caminho)
    if (url) urls.set(id, url)
  }
  return urls
}

/** Quantas fichas do mesmo recorte da lista têm foto. */
export async function contarComFotos(
  client: Cliente,
  recorte: Readonly<{ alcance: string; ocultos: readonly string[]; categoria: string | null }>,
): Promise<number> {
  let consulta = client
    .from("provider_profiles")
    .select("id,provider_reach!inner(active),provider_portfolio_photos!inner(id)", {
      count: "exact",
      head: true,
    })
    .eq("is_deleted", false)
    .eq("provider_reach.active", true)
    .or(recorte.alcance, { referencedTable: "provider_reach" })
  if (recorte.ocultos.length > 0) {
    consulta = consulta.not("id", "in", `(${recorte.ocultos.join(",")})`)
  }
  if (recorte.categoria !== null) {
    consulta = consulta.eq(
      "category",
      recorte.categoria as Database["public"]["Enums"]["provider_category"],
    )
  }
  const { count, error } = await consulta
  if (error) throw error
  return count ?? 0
}
