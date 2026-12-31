import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { log } from "../../../../lib/logger"
import { primeirasFotos } from "../../../../lib/providers/app-negocios-fotos"
import { campoDaVila, marcasDaVila, type VinculoComAVila } from "../../../../lib/providers/vila"

/**
 * O que as rotas de perguntas compartilham entre si.
 *
 * A cidade da sessão, a validação de id e a tradução de erro do banco já moram
 * em `../eventos/_comum`, e são as mesmas para qualquer jornada: importar de lá
 * é melhor do que uma quarta cópia do recorte `kind = 'current'`.
 *
 * Aqui fica só o que é desta jornada: os nomes de quem escreveu. Nome ausente
 * não é falha de leitura — é uma pessoa sem nome público, e a tela diz "Alguém
 * da cidade" em vez de inventar.
 */

export async function nomesDeAutores(
  client: SupabaseClient<Database>,
  ids: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  const unicos = [...new Set(ids)]
  if (unicos.length === 0) return new Map()
  const { data, error } = await client
    .from("profiles")
    .select("user_id, display_name")
    .in("user_id", unicos)
  if (error) throw error
  return new Map((data ?? []).map((perfil) => [perfil.user_id, perfil.display_name]))
}

/**
 * Quantas famílias seguem cada pergunta: só o número, nunca quem. É um detalhe
 * da tela, então falha de leitura vira ausência e a pergunta continua valendo.
 */
export async function contarQuemSegue(
  client: SupabaseClient<Database>,
  ids: readonly string[],
): Promise<ReadonlyMap<string, number>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await client.rpc("count_question_followers", { p_request_ids: [...ids] })
  if (error) {
    log.error("app_pergunta_followers_failed", { error: error.message })
    return new Map()
  }
  return new Map((data ?? []).map((linha) => [linha.request_id, linha.total]))
}

/** "Útil" de uma resposta: o número, a marca de quem lê e se ela pode marcar. Nunca quem marcou. */
export type UtilDaResposta = Readonly<{ total: number; minha: boolean; podeMarcar: boolean }>

const SEM_UTIL: UtilDaResposta = { total: 0, minha: false, podeMarcar: false }

/** Falha de leitura vira ausência: a conversa vale sem o botão. */
export async function uteisDasRespostas(
  client: SupabaseClient<Database>,
  perguntaId: string,
): Promise<(respostaId: string) => UtilDaResposta> {
  const { data, error } = await client.rpc("list_reply_useful", { p_request_id: perguntaId })
  if (error) log.error("app_pergunta_useful_failed", { error: error.message })
  const porResposta = new Map(
    (data ?? []).map((linha) => [
      linha.reply_id,
      { total: linha.total, minha: linha.mine, podeMarcar: linha.can_mark },
    ]),
  )
  return (respostaId) => porResposta.get(respostaId) ?? SEM_UTIL
}

/** Negócio citado numa resposta; `id` nulo é o que não está mais disponível para quem lê. */
export type NegocioCitado = Readonly<{
  id: string | null
  nome: string
  categoria: string
  /** Só vem para quem mora na vila (decisão 0005). */
  vila?: VinculoComAVila
}>

/**
 * Os negócios citados na conversa, por resposta. O banco decide o que esta
 * pessoa pode ver e nunca devolve telefone: o contato fica na página do negócio.
 */
export async function negociosCitados(
  client: SupabaseClient<Database>,
  perguntaId: string,
): Promise<ReadonlyMap<string, NegocioCitado>> {
  const { data, error } = await client.rpc("list_reply_businesses", { p_request_id: perguntaId })
  if (error) {
    log.error("app_pergunta_businesses_failed", { error: error.message })
    return new Map()
  }
  return new Map(
    (data ?? []).map((linha) => [
      linha.reply_id,
      // O tipo gerado não diz que o negócio indisponível volta nulo.
      {
        id: linha.provider_id ?? null,
        nome: linha.display_name ?? "",
        categoria: linha.category ?? "",
      },
    ]),
  )
}

/** Os citados com o selo da vila, que só existe para quem mora nela. */
export async function negociosCitadosComVila(
  client: SupabaseClient<Database>,
  perguntaId: string,
): Promise<ReadonlyMap<string, NegocioCitado>> {
  const citados = await negociosCitados(client, perguntaId)
  const marcas = await marcasDaVila(
    client,
    [...citados.values()].flatMap(({ id }) => id ?? []),
  )
  return new Map(
    [...citados].map(([resposta, citado]) => [
      resposta,
      { ...citado, ...campoDaVila(marcas, citado.id) },
    ]),
  )
}

const LIMITE_DO_TRECHO = 200

/** A resposta que a lista mostra: o trecho e o negócio citado. Nunca quem escreveu. */
export type DestaqueDaPergunta = Readonly<{
  trecho: string
  negocio: Readonly<{ id: string; nome: string; categoria: string; foto: string | null }> | null
}>

/**
 * A resposta mais útil de cada pergunta; no empate, a mais antiga. A leitura é da
 * sessão, sob RLS, e resposta removida não vem. Falha vira ausência: a lista vale sem
 * o trecho.
 */
export async function destaquesDasPerguntas(
  client: SupabaseClient<Database>,
  ids: readonly string[],
): Promise<ReadonlyMap<string, DestaqueDaPergunta>> {
  const destaques = new Map<string, DestaqueDaPergunta>()
  if (ids.length === 0) return destaques
  try {
    const { data, error } = await client
      .from("recommendation_replies")
      .select("id,request_id,body,provider_id")
      .in("request_id", [...ids])
      .eq("is_deleted", false)
      .order("created_at")
      .order("id")
    if (error) throw error
    const porPergunta = new Map<string, NonNullable<typeof data>>()
    for (const resposta of data ?? []) {
      const juntas = porPergunta.get(resposta.request_id)
      if (juntas) juntas.push(resposta)
      else porPergunta.set(resposta.request_id, [resposta])
    }
    const escolhidas = await Promise.all(
      [...porPergunta].map(async ([perguntaId, respostas]) => {
        let melhor = respostas[0]
        if (respostas.length > 1) {
          const util = await uteisDasRespostas(client, perguntaId)
          for (const resposta of respostas) {
            if (melhor && util(resposta.id).total > util(melhor.id).total) melhor = resposta
          }
        }
        // O banco decide se quem lê pode ver o negócio citado.
        const citado = melhor?.provider_id
          ? (await negociosCitados(client, perguntaId)).get(melhor.id)
          : undefined
        return { perguntaId, corpo: melhor?.body ?? "", citado }
      }),
    )
    const negocios = [...new Set(escolhidas.flatMap(({ citado }) => citado?.id ?? []))]
    const fotos = await primeirasFotos(client, negocios).catch(() => {
      log.error("app_pergunta_destaque_photos_failed")
      return new Map<string, string>()
    })
    for (const { perguntaId, corpo, citado } of escolhidas) {
      destaques.set(perguntaId, {
        trecho: corpo.replace(/\s+/g, " ").trim().slice(0, LIMITE_DO_TRECHO),
        negocio: citado?.id
          ? {
              id: citado.id,
              nome: citado.nome,
              categoria: citado.categoria,
              foto: fotos.get(citado.id) ?? null,
            }
          : null,
      })
    }
  } catch (falha) {
    log.error("app_pergunta_destaque_failed", {
      error: falha instanceof Error ? falha.message : "unknown",
    })
  }
  return destaques
}

/**
 * A pergunta como a tela a recebe. UMA função, para todos os caminhos que
 * devolvem uma pergunta — lista da cidade, detalhe e criação em grupo — porque
 * a origem dupla (RUN-178) acrescentou `grupo` ao formato e um caminho que
 * esquecesse o campo quebraria o contrato só nele.
 */
export type LinhaDePergunta = Readonly<{
  id: string
  title: string
  category: Database["public"]["Enums"]["recommendation_category"]
  created_at: string
  is_resolved: boolean
  reply_count: number
  author_id: string
  group_id: string | null
  group_name: string | null
}>

export function apresentarPergunta(
  linha: LinhaDePergunta,
  nomes: ReadonlyMap<string, string>,
  userId: string,
  seguem = 0,
) {
  return {
    id: linha.id,
    titulo: linha.title,
    categoria: linha.category,
    criadaEm: linha.created_at,
    resolvida: linha.is_resolved === true,
    respostas: linha.reply_count,
    seguem,
    propria: linha.author_id !== "" && linha.author_id === userId,
    autor: nomes.get(linha.author_id) ?? "",
    autorId: linha.author_id,
    grupo: linha.group_id === null ? null : { id: linha.group_id, nome: linha.group_name ?? "" },
  }
}
