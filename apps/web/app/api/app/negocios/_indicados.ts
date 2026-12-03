import { PROVIDER_CATEGORY_LABELS, type ProviderCategory } from "@bivaque/domain"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"

// V1-004 — as fichas indicadas: o profissional aceitou o link, então a ficha é pública aos membros
// da cidade (RLS de `indicated_businesses`). Lidas com o cliente da SESSÃO, sem `service_role`.
// O telefone não sai da leitura direta (sem grant de coluna): só pela RPC `get_indicated_business_contact`,
// que repete a regra de cidade. Falha de leitura sobe: nunca vira lista vazia.

type Cliente = SupabaseClient<Database>
type Linha = { id: string; display_name: string; category: ProviderCategory }

export function resumoDoIndicado(linha: Linha) {
  return {
    id: linha.id,
    nome: linha.display_name,
    categoria: linha.category,
    categoriaNome: PROVIDER_CATEGORY_LABELS[linha.category],
    descricao: null,
  }
}

const POR_PAGINA = 20

/** Uma página de fichas indicadas, por cursor (id): nada de teto silencioso. */
export async function indicadosDaCidade(
  client: Cliente,
  cidadeId: string,
  categoria: ProviderCategory | null,
  depois: string | null,
) {
  let consulta = client
    .from("indicated_businesses")
    .select("id,display_name,category")
    .eq("locality_id", cidadeId)
  if (categoria !== null) consulta = consulta.eq("category", categoria)
  if (depois !== null) consulta = consulta.gt("id", depois)
  const { data, error } = await consulta.order("id", { ascending: true }).limit(POR_PAGINA + 1)
  if (error) throw error
  const linhas = data ?? []
  const pagina = linhas.slice(0, POR_PAGINA)
  return {
    indicados: pagina.map(resumoDoIndicado),
    proximo: linhas.length > POR_PAGINA ? (pagina.at(-1)?.id ?? null) : null,
  }
}

export async function indicadoDaCidade(
  client: Cliente,
  cidade: { id: string; nome: string },
  id: string,
) {
  const { data, error } = await client
    .from("indicated_businesses")
    .select("id,display_name,category")
    .eq("id", id)
    .eq("locality_id", cidade.id)
    .maybeSingle()
  if (error) throw error
  if (data === null) return null
  const contato = await client.rpc("get_indicated_business_contact", { p_business_id: id })
  if (contato.error) throw contato.error
  const linha = (contato.data ?? [])[0]
  return {
    ...resumoDoIndicado(data),
    cidade: cidade.nome,
    indicado: true,
    telefone: linha?.contact_phone ?? null,
    minha: linha?.is_mine === true,
    podePedir: false,
    servicos: [],
    horario: null,
    bairros: [],
    foto: null,
    fotoDescricao: null,
  }
}
