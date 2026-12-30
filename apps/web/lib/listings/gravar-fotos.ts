import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { enviarFotoDoAnuncio } from "../storage/listing-photo"
import { isDefiniteSqlRejection } from "../storage/rpc-outcome"
import { createServerClient } from "../supabase/server"

/** Uma foto no conjunto pedido: a que já está no anúncio (`id`) ou a nova (`nova`). */
export type FotoDaEdicao = Readonly<{ id: string }> | Readonly<{ nova: File }>

export type FotoGravada = Readonly<{ id: string; path: string; position: number }>

/** O conjunto pedido cita uma foto que não está mais no anúncio (outra aba já mudou). */
export class FotosMudaram extends Error {}

export async function apagarObjetos(paths: readonly string[], quando: string): Promise<void> {
  if (paths.length === 0) return
  try {
    const limpeza = await createServerClient()
      .storage.from("listing-photos")
      .remove([...paths])
    if (limpeza.error) console.error(`[mercado] falha ao remover ${quando}:`, limpeza.error.message)
  } catch {
    console.error(`[mercado] falha ao remover ${quando}`)
  }
}

/** Troca o conjunto pela capa nova, preservando as demais (cliente que só manda `foto`). */
export function comCapaNova(
  nova: readonly FotoDaEdicao[],
  atuais: readonly FotoGravada[],
): readonly FotoDaEdicao[] {
  const ordenadas = [...atuais].sort((a, b) => a.position - b.position)
  return [...nova, ...ordenadas.slice(1).map((foto) => ({ id: foto.id }))]
}

/**
 * Grava o conjunto inteiro de fotos do desapego na ordem pedida. O upload vem primeiro; a troca das
 * linhas é uma transação só (`set_listing_photos`), pela sessão da pessoa. Objeto novo só é apagado
 * quando está provado que nenhuma linha aponta para ele; o antigo, só depois da troca confirmada.
 */
export async function gravarFotosDoDesapego(
  client: SupabaseClient<Database>,
  userId: string,
  listingId: string,
  pedidas: readonly FotoDaEdicao[],
  atuais: readonly FotoGravada[],
): Promise<void> {
  const porId = new Map(atuais.map((foto) => [foto.id, foto.path]))
  if (pedidas.some((foto) => "id" in foto && !porId.has(foto.id))) throw new FotosMudaram()

  const envios = await Promise.allSettled(
    pedidas.map((foto, posicao) =>
      "id" in foto
        ? Promise.resolve(porId.get(foto.id) as string)
        : enviarFotoDoAnuncio(client, userId, listingId, posicao, foto.nova),
    ),
  )
  const paths: string[] = []
  const novos: string[] = []
  let falha: unknown = null
  for (const [indice, envio] of envios.entries()) {
    if (envio.status === "rejected") {
      falha ??= envio.reason
      continue
    }
    paths.push(envio.value)
    const pedida = pedidas[indice]
    if (pedida !== undefined && "nova" in pedida) novos.push(envio.value)
  }
  if (falha !== null) {
    await apagarObjetos(novos, "foto de um envio incompleto")
    throw falha
  }

  const troca = await client.rpc("set_listing_photos", {
    p_listing_id: listingId,
    p_paths: paths,
    p_new_paths: novos,
  })
  if (troca.error) {
    // Recusa SQL definitiva: nada foi gravado. Sem essa prova, a linha pode existir.
    if (isDefiniteSqlRejection(troca.error)) await apagarObjetos(novos, "objeto sem linha")
    if (troca.error.code === "22023") throw new FotosMudaram()
    throw troca.error
  }
  const sairam = (Array.isArray(troca.data) ? troca.data : []).filter(
    (path): path is string => typeof path === "string" && path.startsWith(`${listingId}/`),
  )
  await apagarObjetos(sairam, "fotos que saíram do anúncio")
}
