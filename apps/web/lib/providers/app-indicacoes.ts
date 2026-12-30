import { PROVIDER_CATEGORY_LABELS } from "@bivaque/domain"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"

type Indicacao = { id: string; nota: string | null; bairro: string | null; dia: string }
type MinhaIndicacao = Indicacao & { mostrarBairro: boolean; notaOcultada: boolean }
type IndicacaoDaConta = MinhaIndicacao & {
  negocioId: string
  negocio: string
  categoria: keyof typeof PROVIDER_CATEGORY_LABELS
}
type Pagina = {
  total: number
  situacao: "nenhuma" | "minha" | "outra-da-familia"
  podeIndicar: boolean
  podeEditar: boolean
  podeEscreverNota: boolean
  minhaIndicacao: MinhaIndicacao | null
  indicacoes: Indicacao[]
  proximo: string | null
}

type Ficha = { p_provider_id: string }
type Escrita = Ficha & { p_body: string | null; p_show_neighborhood: boolean }

// A geração tipa JSONB como Json e não expressa argumentos SQL anuláveis.
type RpcsDeIndicacoes = {
  read_provider_referrals: {
    Args: Database["public"]["Functions"]["read_provider_referrals"]["Args"]
    Returns: Pagina
  }
  list_my_provider_referrals: { Args: never; Returns: IndicacaoDaConta[] }
  add_provider_referral: { Args: Escrita; Returns: MinhaIndicacao }
  edit_provider_referral: { Args: Escrita; Returns: MinhaIndicacao | null }
}

type BancoDeIndicacoes = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Functions"> & {
    Functions: Omit<Database["public"]["Functions"], keyof RpcsDeIndicacoes> & RpcsDeIndicacoes
  }
}

export function clienteDeIndicacoes(cliente: SupabaseClient<Database>) {
  return cliente as unknown as SupabaseClient<BancoDeIndicacoes>
}

export async function contarIndicacoes(cliente: SupabaseClient<Database>, ids: string[]) {
  if (ids.length === 0) return new Map<string, number>()
  const { data, error } = await cliente.rpc("count_provider_referrals", {
    p_provider_ids: ids,
  })
  if (error) throw error
  return new Map(data.map(({ provider_id, total }) => [provider_id, total]))
}

export type NotaDaLista = Readonly<{ texto: string; bairro: string | null }>

/** Uma nota de indicação por negócio, para a lista: sem autor, sem id e sem dia. */
export async function notasDosNegocios(
  cliente: SupabaseClient<Database>,
  ids: string[],
): Promise<ReadonlyMap<string, NotaDaLista>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await cliente.rpc("provider_referral_quotes", { p_provider_ids: ids })
  if (error) throw error
  return new Map(
    (data ?? []).map((linha) => [
      linha.provider_id,
      { texto: linha.quote, bairro: linha.neighborhood ?? null },
    ]),
  )
}

function indicacaoPublica({ id, nota, bairro, dia }: Indicacao): Indicacao {
  return { id, nota, bairro, dia }
}

export function minhaIndicacaoPublica(indicacao: MinhaIndicacao): MinhaIndicacao {
  return {
    ...indicacaoPublica(indicacao),
    mostrarBairro: indicacao.mostrarBairro,
    notaOcultada: indicacao.notaOcultada,
  }
}

export function indicacaoDaConta(indicacao: IndicacaoDaConta) {
  return {
    ...minhaIndicacaoPublica(indicacao),
    negocioId: indicacao.negocioId,
    negocio: indicacao.negocio,
    categoriaNome: PROVIDER_CATEGORY_LABELS[indicacao.categoria],
  }
}

export function paginaPublica(pagina: Pagina): Pagina {
  return {
    total: pagina.total,
    situacao: pagina.situacao,
    podeIndicar: pagina.podeIndicar,
    podeEditar: pagina.podeEditar,
    podeEscreverNota: pagina.podeEscreverNota,
    minhaIndicacao: pagina.minhaIndicacao ? minhaIndicacaoPublica(pagina.minhaIndicacao) : null,
    indicacoes: pagina.indicacoes.map(indicacaoPublica),
    proximo: pagina.proximo,
  }
}
