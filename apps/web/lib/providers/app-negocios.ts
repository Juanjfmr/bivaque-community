import {
  distanciaAteOsBairros,
  fusoDaUf,
  type HorarioSemanal,
  horarioJaServe,
  lerHorarioSemanal,
  minutosAteFechar,
  type Ponto,
  PROVIDER_CATEGORY_LABELS,
  situacaoDoHorario,
} from "@bivaque/domain"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { pausasDosNegocios } from "./app-atendimento"
import { campoDaVila, marcasDaVila } from "./vila"

type Cliente = SupabaseClient<Database>
type Perfil = Pick<
  Database["public"]["Tables"]["provider_profiles"]["Row"],
  "id" | "display_name" | "category" | "bio" | "owner_user_id"
>

// Compatibilidade com o alcance antigo: comunidades só restringem a consulta
// à cidade atual. Não saem no contrato do app nem viram filtro de produto.
export async function alcanceDaCidade(client: Cliente, cidadeId: string): Promise<string> {
  const ids: string[] = []
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await client
      .from("communities")
      .select("id")
      .eq("locality_id", cidadeId)
      .eq("is_deleted", false)
      .range(inicio, inicio + 999)
    if (error) throw error
    for (const linha of data ?? []) ids.push(linha.id)
    if ((data?.length ?? 0) < 1000) break
  }
  const local = `and(scope_type.eq.locality,scope_id.eq.${cidadeId})`
  return ids.length === 0
    ? local
    : `${local},and(scope_type.eq.community,scope_id.in.(${ids.join(",")}))`
}

export function consultaNegocios(client: Cliente, alcance: string) {
  return client
    .from("provider_profiles")
    .select(
      "id,display_name,category,bio,owner_user_id,instagram_handle,external_url,provider_reach!inner(scope_type,scope_id,active)",
    )
    .eq("is_deleted", false)
    .eq("provider_reach.active", true)
    .or(alcance, { referencedTable: "provider_reach" })
}

/** Ids na URL têm teto, como na lista de Negócios. */
const TETO_DE_OCULTOS = 200

/**
 * O total da cidade e os negócios que atendem o bairro, no mesmo recorte da aba Negócios. O
 * bairro casa pelo nome exato, como o filtro Bairro de lá, para "Ver todos" abrir a mesma conta.
 * Para quem mora na vila, o recorte do bairro são os negócios marcados (decisão 0005).
 */
export async function negociosDoInicio(
  client: Cliente,
  cidadeId: string,
  bairro: string | null,
  limite: number,
) {
  const [alcance, ocultos, marcas] = await Promise.all([
    alcanceDaCidade(client, cidadeId),
    client.rpc("hidden_provider_ids"),
    bairro === null ? new Map<string, never>() : marcasDaVila(client),
  ])
  if (ocultos.error) throw ocultos.error
  const fora = (ocultos.data ?? []).slice(0, TETO_DE_OCULTOS)
  const recorte = (soContar: boolean) => {
    const consulta = client
      .from("provider_profiles")
      .select("id,display_name,category,provider_reach!inner(active)", {
        count: "exact",
        head: soContar,
      })
      .eq("is_deleted", false)
      .eq("provider_reach.active", true)
      .or(alcance, { referencedTable: "provider_reach" })
    return fora.length === 0 ? consulta : consulta.not("id", "in", `(${fora.join(",")})`)
  }
  const recorteDoBairro = (nome: string) =>
    marcas.size > 0
      ? recorte(false).in("id", [...marcas.keys()])
      : /* entre aspas: vírgula ou chave no nome não vira outro item do array */
        recorte(false).contains("neighborhoods_served", `{"${nome.replace(/["\\]/g, "\\$&")}"}`)
  const [cidade, doBairro] = await Promise.all([
    recorte(true),
    bairro === null ? null : recorteDoBairro(bairro).order("id", { ascending: true }).limit(limite),
  ])
  if (cidade.error) throw cidade.error
  if (doBairro?.error) throw doBairro.error
  return {
    total: cidade.count,
    marcas,
    bairro:
      doBairro === null
        ? null
        : {
            total: doBairro.count ?? doBairro.data?.length ?? 0,
            itens: (doBairro.data ?? []).map(({ id, display_name, category }) => ({
              id,
              display_name,
              category,
              ...campoDaVila(marcas, id),
            })),
            ...(marcas.size > 0
              ? { moradores: [...marcas.values()].filter((vinculo) => vinculo === "mora").length }
              : {}),
          },
  }
}

const ABERTOS_NO_INICIO = 10

/**
 * "Atendem agora": quem marcou os dias e as horas e está aberto neste momento, sem pausa. Os do
 * bairro da pessoa primeiro; depois, quem fecha antes. Nunca por plano nem pagamento.
 */
export async function negociosAbertos(
  client: Cliente,
  cidade: Readonly<{ id: string; uf?: string }>,
  bairro: string | null,
  agora = new Date(),
) {
  const [alcance, ocultos] = await Promise.all([
    alcanceDaCidade(client, cidade.id),
    client.rpc("hidden_provider_ids"),
  ])
  if (ocultos.error) throw ocultos.error
  const fora = (ocultos.data ?? []).slice(0, TETO_DE_OCULTOS)
  const daCidade = client
    .from("provider_profiles")
    .select("id,provider_reach!inner(active)", { count: "exact", head: true })
    .eq("is_deleted", false)
    .eq("provider_reach.active", true)
    .or(alcance, { referencedTable: "provider_reach" })
  const total = await (fora.length === 0
    ? daCidade
    : daCidade.not("id", "in", `(${fora.join(",")})`))
  if (total.error) throw total.error
  const consulta = client
    .from("provider_profiles")
    .select(
      "id,display_name,category,neighborhoods_served,weekly_hours,provider_reach!inner(active)",
    )
    .eq("is_deleted", false)
    .eq("provider_reach.active", true)
    .or(alcance, { referencedTable: "provider_reach" })
    .not("weekly_hours", "is", null)
  const { data, error } = await (fora.length === 0
    ? consulta
    : consulta.not("id", "in", `(${fora.join(",")})`)
  )
    .order("id", { ascending: true })
    .limit(1000)
  if (error) throw error
  if (!horarioJaServe((data ?? []).length, total.count ?? 0)) return []
  const fuso = fusoDaUf(cidade.uf)
  const abertos = (data ?? []).flatMap((linha) => {
    const semana = lerHorarioSemanal(linha.weekly_hours) ?? null
    const falta = semana === null ? null : minutosAteFechar(semana, agora, fuso)
    if (semana === null || falta === null) return []
    const { tom, detalhe } = situacaoDoHorario(semana, agora, fuso)
    const perto = bairro !== null && (linha.neighborhoods_served ?? []).includes(bairro)
    return [{ linha, tom, detalhe, perto, falta: detalhe === "24 horas" ? Infinity : falta }]
  })
  abertos.sort((a, b) =>
    a.perto !== b.perto ? (a.perto ? -1 : 1) : a.falta === b.falta ? 0 : a.falta - b.falta,
  )
  /* 100 ids por vez cabem na consulta da pausa e sobram para encher o trilho */
  const candidatos = abertos.slice(0, 100)
  const pausas = await pausasDosNegocios(
    client,
    candidatos.map(({ linha }) => linha.id),
  )
  return candidatos
    .filter(({ linha }) => !pausas.has(linha.id))
    .slice(0, ABERTOS_NO_INICIO)
    .map(({ linha: { id, display_name, category }, tom, detalhe }) => ({
      id,
      display_name,
      category,
      tom,
      detalhe,
    }))
}

export function resumoDoNegocio(perfil: Perfil, indicacoes: number) {
  return {
    id: perfil.id,
    nome: perfil.display_name,
    categoria: perfil.category,
    categoriaNome: PROVIDER_CATEGORY_LABELS[perfil.category],
    descricao: perfil.bio,
    reivindicado: perfil.owner_user_id !== null,
    indicacoes,
  }
}

type DadosDaLista = Readonly<{
  bairros: readonly string[]
  modos: readonly string[]
  pagamentos: readonly string[]
  temHorario: boolean
  semana: HorarioSemanal | null
  servicos: number
  fotos: number
}>

const SEM_DADOS: DadosDaLista = {
  bairros: [],
  modos: [],
  pagamentos: [],
  temHorario: false,
  semana: null,
  servicos: 0,
  fotos: 0,
}

/** Quais têm celular público, para o botão Chamar. O número só sai na página de cada um. */
export async function comWhatsApp(
  client: Cliente,
  ids: readonly string[],
): Promise<ReadonlySet<string>> {
  if (ids.length === 0) return new Set()
  const { data, error } = await client.rpc("providers_with_whatsapp", { p_provider_ids: [...ids] })
  if (error) throw error
  return new Set((data ?? []).map((linha) => linha.provider_id))
}

/** O que os filtros e a ordem da lista usam, em uma leitura só, pela RLS da sessão. */
export async function dadosDaLista(
  client: Cliente,
  ids: readonly string[],
): Promise<ReadonlyMap<string, DadosDaLista>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await client
    .from("provider_profiles")
    .select(
      "id,neighborhoods_served,service_modes,payment_methods,opening_hours,weekly_hours,provider_catalog_items(count),provider_portfolio_photos(count)",
    )
    .in("id", [...ids])
  if (error) throw error
  return new Map(
    (data ?? []).map((linha) => [
      linha.id,
      {
        bairros: linha.neighborhoods_served ?? [],
        modos: linha.service_modes ?? [],
        pagamentos: linha.payment_methods ?? [],
        temHorario: linha.opening_hours !== null,
        semana: lerHorarioSemanal(linha.weekly_hours) ?? null,
        servicos: linha.provider_catalog_items[0]?.count ?? 0,
        fotos: linha.provider_portfolio_photos[0]?.count ?? 0,
      },
    ]),
  )
}

/**
 * O que a lista manda de cada negócio para filtrar e ordenar. `completo` é a ordem "Mais
 * completos": citados por famílias primeiro, depois quem mostra mais do trabalho. Não olha
 * plano nem pagamento (ADR-20260925, ADR 0001).
 */
export function recorteDoNegocio(
  resumo: Readonly<{ descricao: string | null; indicacoes: number }>,
  dados: DadosDaLista = SEM_DADOS,
) {
  return {
    bairros: dados.bairros,
    modos: dados.modos,
    aceitaCartao: dados.pagamentos.some((forma) => forma === "debito" || forma === "credito"),
    totalFotos: dados.fotos,
    completo:
      (resumo.indicacoes > 0 ? 20 : 0) +
      (dados.fotos > 0 ? 10 : 0) +
      (resumo.descricao === null ? 0 : 2) +
      (dados.servicos > 0 ? 1 : 0) +
      (dados.temHorario ? 1 : 0) +
      (dados.bairros.length > 0 ? 1 : 0),
  }
}

/**
 * O bairro da linha de resultado. `neighborhoods_served` é onde o negócio atende: só com um
 * único bairro dá para dizer "o bairro dele"; com vários, a linha fica na cidade.
 */
export async function bairrosDosNegocios(client: Cliente, ids: readonly string[]) {
  const bairros = new Map<string, string>()
  if (ids.length === 0) return bairros
  const { data, error } = await client
    .from("provider_profiles")
    .select("id,neighborhoods_served")
    .in("id", [...ids])
  if (error) throw error
  for (const linha of data ?? []) {
    const [bairro, outro] = linha.neighborhoods_served ?? []
    if (bairro !== undefined && outro === undefined) bairros.set(linha.id, bairro)
  }
  return bairros
}

/**
 * A distância do bairro de quem lê até o bairro atendido mais próximo de cada negócio, pelos
 * centros do catálogo. Nenhum endereço entra na conta. Sem bairro no perfil, mapa vazio.
 */
export async function distanciasDosNegocios(
  client: Cliente,
  pessoa: Readonly<{ userId: string; cidadeId: string }>,
  dados: ReadonlyMap<string, DadosDaLista>,
): Promise<ReadonlyMap<string, number>> {
  const distancias = new Map<string, number>()
  const perfil = await client.rpc("get_profile_neighborhood", { p_user_id: pessoa.userId })
  if (perfil.error) throw perfil.error
  if (!perfil.data) return distancias
  const catalogo = await client
    .from("neighborhoods")
    .select("name,center_lat,center_lng")
    .eq("locality_id", pessoa.cidadeId)
  if (catalogo.error) throw catalogo.error
  const centros = new Map<string, Ponto>(
    (catalogo.data ?? []).map((b) => [b.name, { lat: b.center_lat, lng: b.center_lng }]),
  )
  const origem = centros.get(perfil.data) ?? null
  for (const [id, { bairros }] of dados) {
    const km = distanciaAteOsBairros(origem, bairros, centros)
    if (km !== null) distancias.set(id, Math.round(km * 10) / 10)
  }
  return distancias
}
