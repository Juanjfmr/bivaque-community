import { createServerClient } from "@supabase/ssr"
import type { SupabaseClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import type { createServerClient as createServiceClient } from "../supabase/server"

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function cookieAuth() {
  const url = process.env["NEXT_PUBLIC_SUPABASE_URL"]
  const key = process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"]
  if (!url || !key) throw new Error("Supabase público não configurado")
  const store = await cookies()
  return createServerClient(url, key, {
    cookies: { getAll: () => store.getAll(), setAll: () => {} },
  }).auth
}

export async function requireOperatorId(
  client: ReturnType<typeof createServiceClient>,
  session?: { auth: SupabaseClient["auth"]; token: string | undefined },
): Promise<string | null> {
  try {
    const auth = session?.auth ?? (await cookieAuth())
    const {
      data: { user },
      error: authError,
    } = await auth.getUser(session?.token)
    if (authError || !user) return null
    const { data, error } = await auth.mfa.getAuthenticatorAssuranceLevel(session?.token)
    if (error || data?.currentLevel !== "aal2") return null
    const { data: operator, error: operatorError } = await client.rpc("is_current_user_operator", {
      p_user_id: user.id,
    })
    return !operatorError && operator === true ? user.id : null
  } catch {
    return null
  }
}

// Exclusivo da tela MFA: confirma vínculo, mas nunca autoriza dados operacionais.
export async function requireOperatorPendingMfa(client: ReturnType<typeof createServiceClient>) {
  try {
    const auth = await cookieAuth()
    const {
      data: { user },
      error,
    } = await auth.getUser()
    if (error || !user) return null
    const { data: operator, error: operatorError } = await client.rpc("is_current_user_operator", {
      p_user_id: user.id,
    })
    if (operatorError || operator !== true) return null
    const { data: assurance, error: assuranceError } =
      await auth.mfa.getAuthenticatorAssuranceLevel()
    if (assuranceError || assurance?.currentLevel !== "aal1") return null
    const { data: factors, error: factorError } = await auth.mfa.listFactors()
    if (factorError || !factors) return null
    const factor = factors.totp.find((item) => item.status === "verified")
    // Cadastro começado e não confirmado: a chave já pode estar no autenticador da
    // pessoa. Oferecer o código dela evita gerar outra chave a cada recarga.
    const started = factors.all?.find(
      (item) => item.factor_type === "totp" && item.status === "unverified",
    )
    return { factorId: factor?.id ?? null, startedFactorId: factor ? null : (started?.id ?? null) }
  } catch {
    return null
  }
}
