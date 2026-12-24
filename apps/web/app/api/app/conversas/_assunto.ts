import type { AssuntoDaConversa } from "@bivaque/contracts/conversas"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { cidadeDaSessao } from "../../../../lib/locality/cidade-da-sessao"
import { log } from "../../../../lib/logger"
import { alcanceDaCidade, consultaNegocios } from "../../../../lib/providers/app-negocios"
import { grupoDaSessao } from "../grupos/_comum"
import { type AnuncioBruto, fotosDeCapa, precoEfetivo, SELECT_ANUNCIO } from "../mercado/_comum"

type Cliente = SupabaseClient<Database>

/**
 * O assunto que o detalhe da conversa devolve junto das mensagens, lido pela
 * mesma sessão e sob a mesma RLS das rotas próprias de cada tipo. Só sai o que
 * a tela desenha: título, primeira foto assinada e preço em centavos. Nada de
 * endereço, telefone, Força/OM ou qualquer campo que a rota original já não
 * mostre a esta pessoa.
 */
export async function assuntoDaConversa(
  client: Cliente,
  conversa: Readonly<{ context_type: string; context_id: string }>,
  userId: string,
): Promise<AssuntoDaConversa | null> {
  const id = conversa.context_id
  if (id === "") return null
  try {
    return await escolherAssunto(client, conversa.context_type, id, userId)
  } catch (error) {
    // Assunto ilegível vira o rótulo do tipo na tela, como antes; a conversa
    // continua abrindo mesmo com o item removido ou a leitura falhando.
    log.error("app conversa: assunto failed", {
      error: error instanceof Error ? error.message : "unknown",
      userId,
    })
    return null
  }
}

async function escolherAssunto(
  client: Cliente,
  tipo: string,
  id: string,
  userId: string,
): Promise<AssuntoDaConversa | null> {
  if (tipo === "listing") return assuntoDoAnuncio(client, id)
  if (tipo === "provider") return assuntoDoNegocio(client, id, userId)
  if (tipo === "event_question") return assuntoDoEvento(client, id)
  if (tipo === "recommendation_thread") return assuntoDaPergunta(client, id)
  if (tipo === "shared_group") return assuntoDoGrupo(client, id)
  return null
}

async function assuntoDoAnuncio(client: Cliente, id: string): Promise<AssuntoDaConversa | null> {
  const { data, error } = await client
    .from("listings")
    .select(SELECT_ANUNCIO)
    .eq("id", id)
    .maybeSingle()
  if (error) throw error
  if (data === null) return null
  const row = data as unknown as AnuncioBruto
  const capa = (await fotosDeCapa(client, [row])).get(row.id) ?? null
  return { titulo: row.title, foto: capa, precoCents: precoEfetivo(row) }
}

async function assuntoDoNegocio(
  client: Cliente,
  id: string,
  userId: string,
): Promise<AssuntoDaConversa | null> {
  const cidade = await cidadeDaSessao(client, userId)
  if (cidade === null) return null
  const alcance = await alcanceDaCidade(client, cidade.id)
  const perfil = await consultaNegocios(client, alcance).eq("id", id).maybeSingle()
  if (perfil.error) throw perfil.error
  if (perfil.data === null) return null
  const foto = await client
    .from("provider_portfolio_photos")
    .select("photo_path")
    .eq("provider_id", id)
    .order("position")
    .limit(1)
    .maybeSingle()
  if (foto.error) throw foto.error
  let url: string | null = null
  if (foto.data !== null) {
    const assinada = await client.storage
      .from("provider-photos")
      .createSignedUrl(foto.data.photo_path, 300)
    if (assinada.error || !assinada.data?.signedUrl) throw new Error("Mídia indisponível")
    url = assinada.data.signedUrl
  }
  return { titulo: perfil.data.display_name, foto: url, precoCents: null }
}

async function assuntoDoEvento(client: Cliente, id: string): Promise<AssuntoDaConversa | null> {
  const { data, error } = await client.from("events").select("id,title").eq("id", id).maybeSingle()
  if (error) throw error
  if (data === null) return null
  return { titulo: data.title, foto: null, precoCents: null }
}

async function assuntoDaPergunta(client: Cliente, id: string): Promise<AssuntoDaConversa | null> {
  const { data, error } = await client
    .from("recommendation_requests")
    .select("id,title")
    .eq("id", id)
    .maybeSingle()
  if (error) throw error
  if (data === null) return null
  return { titulo: data.title, foto: null, precoCents: null }
}

async function assuntoDoGrupo(client: Cliente, id: string): Promise<AssuntoDaConversa | null> {
  const grupo = await grupoDaSessao(client, id)
  if (!grupo) return null
  return { titulo: grupo.name, foto: null, precoCents: null }
}
