import { BUCKET_FOTOS_DAS_SUGESTOES } from "../providers/sugestoes-negocio"
import type { createServerClient } from "../supabase/server"

export async function removeProviderSuggestionPhotos(
  client: ReturnType<typeof createServerClient>,
): Promise<boolean> {
  try {
    const { data, error } = await client.rpc("list_provider_suggestion_photo_removals")
    if (error || !data) return false
    if (data.length === 0) return true
    const removidas = await client.storage
      .from(BUCKET_FOTOS_DAS_SUGESTOES)
      .remove(data.map(({ photo_path }) => photo_path))
    return removidas.error === null && data.length < 100
  } catch {
    return false
  }
}
