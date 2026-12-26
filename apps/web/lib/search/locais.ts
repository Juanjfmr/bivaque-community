import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { log } from "../logger"

/** Mesma normalização de `search_text` na carga: minúsculas e sem acento. */
export function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
}

const SOLTAS = new Set(
  "a o as os de da do das dos e em no na para pra com que um uma perto alguem indica bom boa procuro preciso quero meu minha filho filha".split(
    " ",
  ),
)

/** "pediatria" acha pediatra; "hospitais" acha hospital. */
const raiz = (palavra: string) =>
  palavra.length > 7
    ? palavra.slice(0, -2)
    : palavra.length > 4
      ? palavra.replace(/s$/, "")
      : palavra

/** Cada palavra precisa aparecer: "pediatra chapada" acha o pediatra da Chapada. */
export function palavrasDoTermo(termo: string): string[] {
  return semAcento(termo)
    .split(/[^a-z0-9]+/)
    .filter((palavra) => palavra !== "" && !SOLTAS.has(palavra))
    .slice(0, 6)
    .map((palavra) => raiz(palavra.slice(0, 40)))
}

type Cliente = SupabaseClient<Database>

export type PedidoDeLocais = Readonly<{
  cidadeId: string
  termo: string
  area?: "health" | "school" | null
  faz?: string
  bairro?: string
  soPublica?: boolean
  /** O bairro da própria pessoa, que vem primeiro. */
  perto?: string | null
  limite: number
  pulo?: number
}>

export type ListaDeLocais = Readonly<{
  total: number
  porTipo: boolean
  soEscolas: boolean
  itens: unknown[]
  especialidades: unknown[]
  bairros: unknown[]
}>

/** Procura sob a sessão de quem pede; quem decide a cidade é a RLS. */
export async function listarLocais(
  client: Cliente,
  pedido: PedidoDeLocais,
): Promise<ListaDeLocais> {
  const { data, error } = await client.rpc("search_local_services", {
    p_locality_id: pedido.cidadeId,
    p_terms: palavrasDoTermo(pedido.termo),
    p_limit: pedido.limite,
    p_offset: pedido.pulo ?? 0,
    p_public_only: pedido.soPublica ?? false,
    ...(pedido.area ? { p_kind: pedido.area } : {}),
    ...(pedido.faz ? { p_specialty: pedido.faz } : {}),
    ...(pedido.bairro ? { p_neighborhood: pedido.bairro } : {}),
    ...(pedido.perto ? { p_near: pedido.perto } : {}),
  })
  if (error) throw error
  const linha = data as Record<string, unknown> | null
  const lista = (chave: string) => (Array.isArray(linha?.[chave]) ? linha[chave] : [])
  if (typeof linha?.["total"] !== "number") throw new Error("lista de locais fora do contrato")
  return {
    total: linha["total"],
    porTipo: linha["by_offer"] === true,
    soEscolas: linha["only_schools"] === true,
    itens: lista("items"),
    especialidades: lista("specialties"),
    bairros: lista("neighborhoods"),
  }
}

/** O bairro do perfil só muda a ordem: sem ele, a lista vale do mesmo jeito. */
export async function bairroDaPessoa(client: Cliente, userId: string): Promise<string | null> {
  const { data, error } = await client.rpc("get_profile_neighborhood", { p_user_id: userId })
  if (error) {
    log.error("app_local_services_neighborhood_failed")
    return null
  }
  return data || null
}
