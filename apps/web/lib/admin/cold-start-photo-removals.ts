import type { createServerClient } from "../supabase/server"

// Os caminhos abandonados são verificados em todas as execuções: um upload
// iniciado antes da remoção ainda pode terminar depois da primeira varredura.
export async function removeColdStartPhotos(
  client: ReturnType<typeof createServerClient>,
): Promise<boolean> {
  try {
    let depois: string | undefined
    for (let pagina = 0; pagina < 100; pagina++) {
      const { data, error } = await client.rpc("list_abandoned_cold_start_photos", {
        ...(depois ? { p_after: depois } : {}),
      })
      if (error) return false
      for (const row of data ?? []) {
        const { error: falha } = await client.storage
          .from("provider-photos")
          .remove([row.photo_path])
        if (falha) return false
      }
      if ((data?.length ?? 0) < 100) break
      const ultimo = data?.at(-1)?.id
      if (!ultimo || ultimo === depois || pagina === 99) return false
      depois = ultimo
    }
    const { data, error } = await client.rpc("list_cold_start_photo_deletions")
    if (error) return false
    for (const row of data ?? []) {
      const { error: falha } = await client.storage.from("provider-photos").remove([row.photo_path])
      if (falha) return false
      const confirmacao = await client.rpc("ack_cold_start_photo_deletion", { p_id: row.id })
      if (confirmacao.error) return false
    }
    return (data?.length ?? 0) < 100
  } catch {
    return false
  }
}
