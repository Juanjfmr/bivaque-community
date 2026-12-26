import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"

// F07 — como o negócio atende, o que aceita de pagamento e a pausa que vale hoje.
//
// As listas são fechadas e iguais aos CHECKs de `provider_profiles`; o app traduz os
// códigos. A pausa sai só por `provider_pauses`, que já aplica o alcance da ficha e o
// dia da cidade do negócio: nenhuma data vencida chega aqui.

type Cliente = SupabaseClient<Database>

export const MODOS_DE_ATENDIMENTO = [
  "em_casa",
  "entrega",
  "retirada",
  "encomenda",
  "hora_marcada",
  "orcamento_gratis",
  "garantia",
  "emergencia",
] as const

export const FORMAS_DE_PAGAMENTO = ["pix", "dinheiro", "debito", "credito", "parcelado"] as const

export type Pausa = Readonly<{
  /** "Hoje não atendo" ligado para o dia de hoje. */
  hoje: boolean
  /** Dia da volta das férias (AAAA-MM-DD), ou `null` sem férias em curso. */
  voltaEm: string | null
}>

export type Atendimento = Readonly<{
  modos: readonly string[]
  pagamentos: readonly string[]
  pausa: Pausa | null
}>

export async function pausasDosNegocios(
  client: Cliente,
  ids: readonly string[],
): Promise<ReadonlyMap<string, Pausa>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await client.rpc("provider_pauses", { p_provider_ids: [...ids] })
  if (error) throw error
  return new Map(
    (data ?? []).map((linha) => [
      linha.provider_id,
      { hoje: linha.closed_today, voltaEm: linha.back_on ?? null },
    ]),
  )
}

/** Na ordem das listas do app, e não na ordem alfabética do banco. */
function naOrdem(lista: readonly string[], valores: readonly string[] | null | undefined) {
  return lista.filter((item) => valores?.includes(item))
}

export async function atendimentoDaFicha(
  client: Cliente,
  providerId: string,
): Promise<Atendimento> {
  const [perfil, pausas] = await Promise.all([
    client
      .from("provider_profiles")
      .select("service_modes,payment_methods")
      .eq("id", providerId)
      .maybeSingle(),
    pausasDosNegocios(client, [providerId]),
  ])
  if (perfil.error) throw perfil.error
  return {
    modos: naOrdem(MODOS_DE_ATENDIMENTO, perfil.data?.service_modes),
    pagamentos: naOrdem(FORMAS_DE_PAGAMENTO, perfil.data?.payment_methods),
    pausa: pausas.get(providerId) ?? null,
  }
}
