import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { formatarCep } from "../../../../lib/geo/cep"
import { cidadeDaSessao } from "../../../../lib/locality/cidade-da-sessao"

/**
 * O que as rotas da área "Você" compartilham (RUN-016 / ADR-20261105).
 *
 * O dono é SEMPRE `auth.sessao.usuario.id`; nada aqui aceita um id de fora. O
 * cliente é o da sessão, sob RLS: a autorização é a policy, não um filtro que
 * esta camada inventa.
 *
 * Falha de leitura sobe (`throw`): a rota decide entre 503 e seguir, e um erro
 * de banco nunca vira lista vazia.
 */

type Cliente = SupabaseClient<Database>

export type LocalizacaoDoPerfil = Readonly<{ cep: string | null; definida: boolean }>
/** A cidade do vínculo `current`, com o id que o formulário de mudança usa. */
export type CidadeDoPerfil = Readonly<{ id: string; nome: string }>
/**
 * A cidade que a pessoa está deixando (`kind = 'leaving'`): quem está em
 * transferência tem duas linhas de vínculo e só esta diz até quando a origem
 * continua valendo (`endsAt` + `readOnly`, o espelho de `access = 'read_only'`
 * depois de a data passar).
 */
export type SaidaDoPerfil = Readonly<{
  id: string
  nome: string
  uf: string
  endsAt: string
  readOnly: boolean
}>
export type PerfilDaPessoa = Readonly<{
  nome: string
  bio: string | null
  cidade: CidadeDoPerfil
  outbound: SaidaDoPerfil | null
  localizacao: LocalizacaoDoPerfil
  /** false quando o CEP existe mas nenhuma fonte o localiza (ADR-20261112). */
  distanciaDisponivel: boolean
}>
export type ContagensDoPerfil = Readonly<{
  salvos: number
  anuncios: number
  perguntas: number
  grupos: number
}>
export type PerfilDaConta = Readonly<{
  perfil: PerfilDaPessoa
  contagens: ContagensDoPerfil
  conta: Readonly<{ exclusaoPendente: boolean }>
}>

/**
 * O CEP do dono da sessão, a marca de definida e se há posição — nunca a
 * coordenada em si.
 *
 * A função do banco resolve o dono por `auth.uid()`; esta camada não aceita id
 * de fora. Falha sobe: perfil vazio não é "sem localização".
 */
export async function localizacaoDaSessao(
  client: Cliente,
): Promise<Readonly<{ localizacao: LocalizacaoDoPerfil; distanciaDisponivel: boolean }>> {
  const { data, error } = await client.rpc("get_my_profile_location")
  if (error) throw error
  const linha = data[0]
  if (linha === undefined)
    return { localizacao: { cep: null, definida: false }, distanciaDisponivel: false }
  // O gerador de tipos trata colunas de `returns table` como não nulas; o CEP
  // do perfil é anulável de verdade, então quem decide é o valor em runtime.
  const cep: unknown = linha.cep
  return {
    localizacao: {
      cep: typeof cep === "string" ? formatarCep(cep) : null,
      definida: linha.definida === true,
    },
    distanciaDisponivel: linha.com_coordenada === true,
  }
}

/**
 * A cidade de saída da sessão, ou `null` para quem não está em transferência.
 *
 * Mesmo recorte do layout da web: o vínculo `leaving` é único por pessoa
 * (índice `one_leaving_per_user`), então `maybeSingle` é a leitura certa.
 * `endsAt` vazio quando a data não está declarada, como lá — a tela decide o
 * que dizer sem inventar prazo. Erro sobe: falha de leitura não é "sem saída".
 */
export async function saidaDaSessao(
  client: Cliente,
  userId: string,
): Promise<SaidaDoPerfil | null> {
  const { data, error } = await client
    .from("locality_memberships")
    .select("locality_id, leaving_at, access, localities(city_name, state_code)")
    .eq("user_id", userId)
    .eq("kind", "leaving")
    .maybeSingle()
  if (error) throw error
  if (data === null) return null
  return {
    id: data.locality_id,
    nome: data.localities?.city_name ?? "",
    uf: data.localities?.state_code ?? "",
    endsAt: data.leaving_at ?? "",
    readOnly: data.access === "read_only",
  }
}

/** O código do IBGE da cidade atual da sessão, ou `null` sem vínculo. Erro sobe. */
export async function ibgeDaCidade(client: Cliente, userId: string): Promise<string | null> {
  const { data, error } = await client
    .from("locality_memberships")
    .select("localities(ibge_code)")
    .eq("user_id", userId)
    .eq("kind", "current")
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data?.localities?.ibge_code ?? null
}

/** O perfil da sessão, ou `null` quando a linha não existe. */
export async function perfilDaSessao(
  client: Cliente,
  userId: string,
): Promise<PerfilDaPessoa | null> {
  const { data, error } = await client
    .from("profiles")
    .select("display_name,bio")
    .eq("user_id", userId)
    .maybeSingle()
  if (error) throw error
  if (data === null) return null
  const [cidade, outbound, { localizacao, distanciaDisponivel }] = await Promise.all([
    cidadeDaSessao(client, userId),
    saidaDaSessao(client, userId),
    localizacaoDaSessao(client),
  ])
  return {
    nome: data.display_name,
    bio: data.bio,
    cidade: { id: cidade?.id ?? "", nome: cidade?.nome ?? "" },
    outbound,
    localizacao,
    distanciaDisponivel,
  }
}

async function contarSalvos(client: Cliente, userId: string): Promise<number> {
  const { count, error } = await client
    .from("listing_saves")
    .select("listing_id", { count: "exact", head: true })
    .eq("user_id", userId)
  if (error) throw error
  return count ?? 0
}

async function contarAnuncios(client: Cliente, userId: string): Promise<number> {
  const { count, error } = await client
    .from("listings")
    .select("id", { count: "exact", head: true })
    .eq("owner_user_id", userId)
  if (error) throw error
  return count ?? 0
}

async function contarPerguntas(client: Cliente, userId: string): Promise<number> {
  const { count, error } = await client
    .from("recommendation_requests")
    .select("id", { count: "exact", head: true })
    .eq("author_id", userId)
    .eq("is_deleted", false)
  if (error) throw error
  return count ?? 0
}

async function contarGrupos(client: Cliente, userId: string): Promise<number> {
  const { count, error } = await client
    .from("group_memberships")
    .select("group_id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("status", "approved")
  if (error) throw error
  return count ?? 0
}

/** O corpo de `GET /api/app/voce`; `null` é sessão sem perfil. */
export async function lerConta(client: Cliente, userId: string): Promise<PerfilDaConta | null> {
  const [perfil, salvos, anuncios, perguntas, grupos, pendente] = await Promise.all([
    perfilDaSessao(client, userId),
    contarSalvos(client, userId),
    contarAnuncios(client, userId),
    contarPerguntas(client, userId),
    contarGrupos(client, userId),
    client.rpc("is_account_deletion_pending"),
  ])
  if (pendente.error) throw pendente.error
  if (perfil === null) return null
  return {
    perfil,
    contagens: { salvos, anuncios, perguntas, grupos },
    conta: { exclusaoPendente: pendente.data === true },
  }
}
