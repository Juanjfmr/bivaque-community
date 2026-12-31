import { type HorarioSemanal, lerHorarioSemanal, PROVIDER_CATEGORY_LABELS } from "@bivaque/domain"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { type Atendimento, atendimentoDaFicha } from "../../../../lib/providers/app-atendimento"
import {
  fichaDoDono,
  fotosDaFicha,
  type NegocioDoDono,
} from "../../../../lib/providers/app-negocio"

// V1-003 — a ficha rica do PRÓPRIO negócio: horário, bairros atendidos e preço de
// referência dos itens do catálogo, além do que `negocioDoDono` já devolvia. Mora aqui
// (e não em lib/providers) para a rota de negócio e a ficha do prestador montarem o
// mesmo payload, com o mesmo cliente da SESSÃO sob RLS e sem `service_role`.

type Cliente = SupabaseClient<Database>

/** O maior preço de referência aceito: o mesmo teto da coluna (R$ 1.000.000,00). */
export const PRECO_MAXIMO_EM_CENTAVOS = 100_000_000

export type ServicoComPreco = Readonly<{
  id: string
  titulo: string
  descricao: string | null
  /** Preço de referência em centavos; `null` é "sob consulta", nunca zero. */
  precoCentavos: number | null
}>

export type FichaRica = Omit<NegocioDoDono, "servicos"> &
  Readonly<{
    servicos: readonly ServicoComPreco[]
    horario: string | null
    semana: HorarioSemanal | null
    bairros: readonly string[]
  }> &
  Atendimento

/** Preço do corpo: `undefined` = não veio; `null` = sem preço; inteiro 0..teto. */
export function precoDoCorpo(
  valor: unknown,
): { ok: true; valor: number | null | undefined } | { ok: false } {
  if (valor === undefined) return { ok: true, valor: undefined }
  if (valor === null) return { ok: true, valor: null }
  if (
    typeof valor !== "number" ||
    !Number.isInteger(valor) ||
    valor < 0 ||
    valor > PRECO_MAXIMO_EM_CENTAVOS
  )
    return { ok: false }
  return { ok: true, valor }
}

export async function servicosComPreco(
  client: Cliente,
  providerId: string,
): Promise<readonly ServicoComPreco[]> {
  const { data, error } = await client
    .from("provider_catalog_items")
    .select("id,title,description,price_cents")
    .eq("provider_id", providerId)
    .order("position")
  if (error) throw error
  return (
    (data ?? []) as {
      id: string
      title: string
      description: string | null
      price_cents?: number | null
    }[]
  ).map((linha) => ({
    id: linha.id,
    titulo: linha.title,
    descricao: linha.description,
    precoCentavos: linha.price_cents ?? null,
  }))
}

export type DetalhesDaFicha = Readonly<{
  horario: string | null
  semana: HorarioSemanal | null
  bairros: readonly string[]
}>

export async function detalhesDaFicha(
  client: Cliente,
  providerId: string,
): Promise<DetalhesDaFicha> {
  const { data, error } = await client
    .from("provider_profiles")
    .select("opening_hours,weekly_hours,neighborhoods_served")
    .eq("id", providerId)
    .maybeSingle()
  if (error) throw error
  const linha = data as {
    opening_hours?: string | null
    weekly_hours?: unknown
    neighborhoods_served?: string[] | null
  } | null
  return {
    horario: linha?.opening_hours ?? null,
    semana: lerHorarioSemanal(linha?.weekly_hours) ?? null,
    bairros: linha?.neighborhoods_served ?? [],
  }
}

/** A ficha inteira do dono da sessão, ou `null` para quem ainda não tem. */
export async function fichaRicaDoDono(client: Cliente, userId: string): Promise<FichaRica | null> {
  const ficha = await fichaDoDono(client, userId)
  if (ficha === null) return null
  const [servicos, fotos, detalhes, atendimento] = await Promise.all([
    servicosComPreco(client, ficha.id),
    fotosDaFicha(client, ficha.id),
    detalhesDaFicha(client, ficha.id),
    atendimentoDaFicha(client, ficha.id),
  ])
  return {
    id: ficha.id,
    nome: ficha.display_name,
    categoria: ficha.category,
    categoriaNome: PROVIDER_CATEGORY_LABELS[ficha.category],
    descricao: ficha.bio,
    servicos,
    fotos,
    horario: detalhes.horario,
    semana: detalhes.semana,
    bairros: detalhes.bairros,
    ...atendimento,
  }
}
