import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { responder } from "./rota-do-app"

export function ehNivelDoisNecessario(erro: unknown): boolean {
  if (typeof erro !== "object" || erro === null) return false
  const valor = erro as { code?: unknown; message?: unknown }
  return (
    valor.code === "42501" &&
    typeof valor.message === "string" &&
    valor.message.includes("level_two_required")
  )
}

export function respostaNivelDois(request: Request) {
  return responder(
    request,
    {
      erro: "nivel-dois-necessario",
      motivo: "Confirme com seu e-mail funcional ou um documento para usar esta parte.",
      caminhos: ["email-funcional", "documento"],
    },
    403,
  )
}

/** Confere o nivel antes de gravar no Storage, com excecao para prestador ativo. */
export async function conferirNivelParaUpload(
  client: SupabaseClient<Database>,
  prestador?: { servico: SupabaseClient<Database>; userId: string },
): Promise<"ok" | "nivel" | "indisponivel"> {
  try {
    const nivel = await client.rpc("my_access_level")
    if (nivel.error || ![0, 1, 2].includes(nivel.data)) return "indisponivel"
    if (nivel.data === 2) return "ok"
    if (prestador !== undefined) {
      const resultado = await prestador.servico.rpc("is_provider_account", { p_user_id: prestador.userId })
      if (resultado.error || typeof resultado.data !== "boolean") return "indisponivel"
      if (resultado.data) return "ok"
    }
    return "nivel"
  } catch {
    return "indisponivel"
  }
}
