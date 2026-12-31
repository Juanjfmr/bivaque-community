import type { SupabaseClient } from "@supabase/supabase-js"
import type { NextRequest, NextResponse } from "next/server"
import type { Database } from "supabase/database.generated"
import { exigirSessao, opcoesDoApp, responder } from "../../../../lib/app-api/rota-do-app"
import { lerLocaisDosEventos } from "../../../../lib/events/locais-dos-eventos"
import { filtroNaLista } from "../../../../lib/listings/prazo"
import { cidadeDaSessao } from "../../../../lib/locality/cidade-da-sessao"
import { log } from "../../../../lib/logger"
import { negociosAbertos, negociosDoInicio } from "../../../../lib/providers/app-negocios"
import { campoDaVila } from "../../../../lib/providers/vila"
import { contarMembrosAprovados } from "../../../../lib/search/contagem-de-membros"
import { fotosDeCapa } from "../mercado/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const TAMANHO = 20

/**
 * As lentes do Início (V1-002, ADR-20261130). A lista é a do app
 * (`apps/app/lib/lentes.ts`); aqui ela é a que a rota aceita. Vila não é lente: quem mora
 * nela vê os negócios da vila no recorte do próprio bairro (decisão 0005).
 */
const LENTES = ["cidade", "bairro"] as const
type LenteDoInicio = (typeof LENTES)[number]

/**
 * Chegada "recente": a data declarada cai entre 120 dias atrás e 90 dias à
 * frente. Fora disso o cartão não aparece (a pessoa já se instalou, ou a chegada
 * ainda está longe demais para ser o próximo passo).
 */
const DIAS_ANTES_DA_CHEGADA = 120
const DIAS_DEPOIS_DA_CHEGADA = 90

type Cliente = SupabaseClient<Database>

function diaDeslocado(dias: number): string {
  const data = new Date()
  data.setUTCDate(data.getUTCDate() + dias)
  return data.toISOString().slice(0, 10)
}

/**
 * Texto literal para `ilike`: os curingas (`%`, `_`) e a própria barra viram
 * caracteres comuns. Assim o bairro casa só com o nome, sem caixa, e nunca como
 * padrão (um bairro com `%` não vira "todos").
 *
 * Limite: `ilike` não tira acento. "Flôres" não casa com "Flores".
 */
function literalParaIlike(texto: string): string {
  return texto.replace(/[\\%_]/g, (caractere) => `\\${caractere}`)
}

/**
 * O bairro do próprio membro, pela função do banco (dono sempre vê o próprio). O
 * id vem da sessão, nunca do pedido. Sem bairro, `null`: a opção Bairro some.
 */
async function bairroDaSessao(client: Cliente, userId: string): Promise<string | null> {
  const { data, error } = await client.rpc("get_profile_neighborhood", { p_user_id: userId })
  if (error) throw error
  return typeof data === "string" && data.trim() !== "" ? data : null
}

/**
 * A chegada declarada no cadastro, só quando é recente. A linha é a da própria
 * pessoa (RLS `member_entry_moments_select_self`).
 */
async function chegadaRecente(client: Cliente, userId: string): Promise<{ data: string } | null> {
  const { data, error } = await client
    .from("member_entry_moments")
    .select("moment,arrival_date")
    .eq("user_id", userId)
    .maybeSingle()
  if (error) throw error
  if (data === null || data.moment !== "arriving" || data.arrival_date === null) return null
  const minima = diaDeslocado(-DIAS_ANTES_DA_CHEGADA)
  const maxima = diaDeslocado(DIAS_DEPOIS_DA_CHEGADA)
  return data.arrival_date >= minima && data.arrival_date <= maxima
    ? { data: data.arrival_date }
    : null
}

/**
 * Leitura que não derruba o Início: falha vira `null` e fica no log, sem id nem
 * texto da pessoa. O bairro falho serve a lente Cidade; a chegada falha, sem cartão.
 */
function leituraParcialFalhou(
  leitura: "bairro" | "chegada" | "negocios" | "abertos",
  falha: unknown,
): null {
  log.error("app inicio: leitura parcial indisponivel", {
    leitura,
    error: falha instanceof Error ? falha.message : "unknown",
  })
  return null
}

/**
 * Anúncios ativos da cidade, do mais novo para o mais antigo. A cidade é sempre
 * o filtro; o bairro só estreita dentro dela (V1-002).
 */
async function consultaDeAnuncios(
  client: Cliente,
  cidadeId: string,
  bairro: string | null,
  inicio: number,
  fim: number,
) {
  let consulta = client
    .from("listings")
    .select("id,title,kind,price_cents,neighborhood,listing_photos(path,position)")
    .eq("locality_id", cidadeId)
    .eq("status", "active")
    .or(filtroNaLista())
  if (bairro !== null) consulta = consulta.ilike("neighborhood", literalParaIlike(bairro))
  return await consulta
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(inicio, fim)
}

/**
 * Os grupos da cidade dos quais a pessoa participa, com a contagem de membros.
 * Tudo sob a RLS da sessão: só aparece o que a própria pessoa já enxerga. A
 * contagem não usa embed (`group_memberships(count)`): o grant de
 * `group_memberships` é por coluna e o embed daria 403 (ver o helper).
 */
async function gruposDaPessoa(client: Cliente, userId: string, cidadeId: string) {
  const minhas = await client
    .from("group_memberships")
    .select("group_id")
    .eq("user_id", userId)
    .eq("status", "approved")
  if (minhas.error) throw minhas.error
  const ids = [...new Set((minhas.data ?? []).map((linha) => linha.group_id))]
  if (ids.length === 0) return []
  const grupos = await client
    .from("groups")
    .select("id,name")
    .in("id", ids)
    .eq("locality_id", cidadeId)
    .eq("is_deleted", false)
    .order("name")
    .limit(TAMANHO)
  if (grupos.error) throw grupos.error
  const linhas = grupos.data ?? []
  const membros = await contarMembrosAprovados(
    client,
    linhas.map((grupo) => grupo.id),
  )
  return linhas.map((grupo) => ({
    id: grupo.id,
    name: grupo.name,
    members: membros.get(grupo.id) ?? 0,
  }))
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const url = new URL(request.url)
  const valor = url.searchParams.get("pagina")
  const pagina = valor === null ? 1 : Number(valor)
  if (!Number.isInteger(pagina) || pagina < 1 || pagina > 100) {
    return responder(request, { erro: "parametro-invalido" }, 400)
  }
  // Lente fora da lista (Vila, caixa alta, vazio) é recusada antes de qualquer consulta.
  const lentePedida = url.searchParams.get("lente") ?? "cidade"
  if (!(LENTES as readonly string[]).includes(lentePedida)) {
    return responder(request, { erro: "parametro-invalido" }, 400)
  }
  try {
    const client = auth.sessao.cliente
    const userId = auth.sessao.usuario.id
    const cidade = await cidadeDaSessao(client, userId)
    if (cidade === null) return responder(request, { erro: "sem-cidade" }, 403)
    const inicio = (pagina - 1) * TAMANHO
    const fim = inicio + TAMANHO
    // Negócios, grupos e a chegada só na primeira página: não têm paginação própria.
    const primeira = pagina === 1
    // Com Bairro pedido, o filtro depende do bairro lido agora: os anúncios vêm
    // depois dele. Nos outros casos, todas as leituras correm juntas.
    const anunciosDependemDoBairro = lentePedida === "bairro"
    // Bairro, chegada e contagem de negócios são leituras à parte: se uma falha, o Início segue.
    const lendoBairro = bairroDaSessao(client, userId).catch((falha: unknown) =>
      leituraParcialFalhou("bairro", falha),
    )
    const [
      bairro,
      contagem,
      abertos,
      chegada,
      perguntas,
      eventos,
      anunciosDeInicio,
      negocios,
      grupos,
    ] = await Promise.all([
      lendoBairro,
      primeira
        ? lendoBairro
            .then((bairro) => negociosDoInicio(client, cidade.id, bairro, TAMANHO))
            .catch((falha: unknown) => leituraParcialFalhou("negocios", falha))
        : Promise.resolve(null),
      primeira
        ? lendoBairro
            .then((bairro) => negociosAbertos(client, cidade, bairro))
            .catch((falha: unknown) => leituraParcialFalhou("abertos", falha))
        : Promise.resolve(null),
      primeira
        ? chegadaRecente(client, userId).catch((falha: unknown) =>
            leituraParcialFalhou("chegada", falha),
          )
        : Promise.resolve(null),
      // A RPC já esconde as perguntas que a própria pessoa ocultou (hidden_questions).
      client.rpc("list_indications", {
        p_locality_id: cidade.id,
        p_resolved: false,
        p_limit: TAMANHO + 1,
        p_offset: inicio,
      }),
      client
        .from("events")
        .select("id,title,starts_at,organizer_id")
        .eq("locality_id", cidade.id)
        .eq("status", "upcoming")
        .gte("starts_at", new Date().toISOString())
        .order("starts_at", { ascending: true })
        .order("id", { ascending: true })
        .range(inicio, fim),
      anunciosDependemDoBairro
        ? Promise.resolve(null)
        : consultaDeAnuncios(client, cidade.id, null, inicio, fim),
      // O alcance de cada negócio é decidido dentro da RPC (can_see_provider).
      primeira ? client.rpc("search_providers") : Promise.resolve({ data: [], error: null }),
      primeira ? gruposDaPessoa(client, userId, cidade.id) : Promise.resolve([]),
    ])
    // Sem bairro no perfil (ou falha ao lê-lo), Bairro vira cidade inteira.
    const lente: LenteDoInicio = lentePedida === "bairro" && bairro !== null ? "bairro" : "cidade"
    const anuncios =
      anunciosDeInicio ??
      (await consultaDeAnuncios(client, cidade.id, lente === "bairro" ? bairro : null, inicio, fim))
    if (perguntas.error || eventos.error || anuncios.error || negocios.error) {
      throw new Error("leitura indisponível")
    }
    const listas = [perguntas.data ?? [], eventos.data ?? [], anuncios.data ?? []] as const
    const eventosDaPagina = listas[1].slice(0, TAMANHO)
    const anunciosDaPagina = listas[2].slice(0, TAMANHO)
    const [{ locais, nivel }, fotos] = await Promise.all([
      lerLocaisDosEventos(
        client,
        eventosDaPagina.map((linha) => linha.id),
      ),
      // Foto que não assina vira `null` no anúncio; nunca derruba o Início.
      fotosDeCapa(client, anunciosDaPagina).catch((falha: unknown) => {
        log.error("app inicio: foto indisponivel", {
          error: falha instanceof Error ? falha.message : "unknown",
        })
        return new Map<string, string | null>()
      }),
    ])
    return responder(
      request,
      {
        cidade: cidade.nome,
        perguntas: listas[0].slice(0, TAMANHO).map((linha) => ({
          id: linha.id,
          title: linha.title,
          reply_count: linha.reply_count,
          is_resolved: linha.is_resolved,
          created_at: linha.created_at,
          group_name: linha.group_name,
        })),
        eventos: eventosDaPagina.map((linha) => {
          const local = locais.get(linha.id) ?? null
          return {
            id: linha.id,
            title: linha.title,
            starts_at: linha.starts_at,
            local,
            localRestrito: linha.organizer_id !== userId && nivel < 2,
            // `venue` é o nome que o app lê (apps/app/lib/dados/inicio.ts).
            venue: local,
          }
        }),
        anuncios: anunciosDaPagina.map((linha) => ({
          id: linha.id,
          title: linha.title,
          kind: linha.kind,
          price_cents: linha.price_cents,
          neighborhood: linha.neighborhood,
          foto: fotos.get(linha.id) ?? null,
        })),
        negocios: (negocios.data ?? []).slice(0, TAMANHO).map((linha) => ({
          id: linha.id,
          display_name: linha.display_name,
          category: linha.category,
          ...(contagem === null ? {} : campoDaVila(contagem.marcas, linha.id)),
        })),
        // Sem a leitura, a tela fica sem o total e sem o recorte por bairro.
        negocios_total: contagem?.total ?? null,
        negocios_bairro: contagem?.bairro ?? null,
        negocios_abertos: abertos ?? [],
        grupos,
        proximo: listas.some((lista) => lista.length > TAMANHO) ? pagina + 1 : null,
        // A lente efetiva (Bairro só com bairro no perfil), o bairro do próprio
        // membro para a tela decidir se a opção existe, e a chegada recente.
        lente,
        bairro,
        chegada,
      },
      200,
    )
  } catch {
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
