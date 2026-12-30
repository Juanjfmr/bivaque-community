import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"

type Cliente = SupabaseClient<Database>

/** As primeiras fotos de cada ficha da página, na ordem da ficha, com URL assinada curta. */
export async function fotosDaLista(
  client: Cliente,
  ids: readonly string[],
  porNegocio: number,
): Promise<ReadonlyMap<string, readonly string[]>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await client
    .from("provider_portfolio_photos")
    .select("provider_id,photo_path")
    .in("provider_id", [...ids])
    .order("position")
  if (error) throw error
  const caminhos = new Map<string, string[]>()
  for (const linha of data ?? []) {
    const doNegocio = caminhos.get(linha.provider_id) ?? []
    if (doNegocio.length < porNegocio)
      caminhos.set(linha.provider_id, [...doNegocio, linha.photo_path])
  }
  if (caminhos.size === 0) return new Map()
  const assinadas = await client.storage
    .from("provider-photos")
    .createSignedUrls([...caminhos.values()].flat(), 300)
  if (assinadas.error) throw assinadas.error
  const porCaminho = new Map(assinadas.data.map((item) => [item.path, item.signedUrl]))
  const urls = new Map<string, readonly string[]>()
  for (const [id, doNegocio] of caminhos) {
    const abertas = doNegocio.flatMap((caminho) => porCaminho.get(caminho) || [])
    if (abertas.length > 0) urls.set(id, abertas)
  }
  return urls
}

/** A primeira foto de cada ficha da página, com URL assinada curta. */
export async function primeirasFotos(
  client: Cliente,
  ids: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  const fotos = await fotosDaLista(client, ids, 1)
  return new Map([...fotos].flatMap(([id, [primeira]]) => (primeira ? [[id, primeira]] : [])))
}

/**
 * Todas as fotos do trabalho, na ordem da ficha, com URL assinada curta. Um objeto que
 * não assina (linha reservada sem arquivo) fica de fora; se nenhum assina, é falha de leitura.
 */
export async function fotosDaGaleria(
  client: Cliente,
  id: string,
): Promise<readonly { url: string; descricao: string | null }[]> {
  const { data, error } = await client
    .from("provider_portfolio_photos")
    .select("photo_path,caption")
    .eq("provider_id", id)
    .order("position")
  if (error) throw error
  const linhas = data ?? []
  if (linhas.length === 0) return []
  const assinadas = await client.storage.from("provider-photos").createSignedUrls(
    linhas.map((linha) => linha.photo_path),
    300,
  )
  if (assinadas.error) throw assinadas.error
  const porCaminho = new Map(assinadas.data.map((item) => [item.path, item.signedUrl]))
  const fotos = linhas.flatMap((linha) => {
    const url = porCaminho.get(linha.photo_path)
    return url ? [{ url, descricao: linha.caption }] : []
  })
  if (fotos.length === 0) throw new Error("Mídia indisponível")
  return fotos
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
