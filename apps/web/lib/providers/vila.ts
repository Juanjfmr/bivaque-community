import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { log } from "../logger"
import { semAcento } from "../search/locais"

/** O negócio é de quem mora na vila, ou só entrega nela. */
export type VinculoComAVila = "mora" | "entrega"
export type MarcasDaVila = ReadonlyMap<string, VinculoComAVila>

/**
 * As marcas que a sessão pode ler. Quem decide é a RLS de `provider_village_marks`: só
 * recebe linha quem tem a vila como bairro no perfil (decisão 0005). Para os outros o mapa
 * é vazio e a resposta da API não leva campo nenhum sobre a vila. É apoio: a falha vira
 * ausência, sem derrubar a tela.
 */
export async function marcasDaVila(
  client: SupabaseClient<Database>,
  ids?: readonly string[],
): Promise<MarcasDaVila> {
  if (ids?.length === 0) return new Map()
  try {
    const consulta = client.from("provider_village_marks").select("provider_id,relation")
    const { data, error } = await (ids === undefined
      ? consulta
      : consulta.in("provider_id", [...ids]))
    if (error) throw error
    return new Map(
      (data ?? []).map((linha) => [
        linha.provider_id,
        linha.relation === "lives" ? "mora" : "entrega",
      ]),
    )
  } catch {
    log.error("app_negocios_village_failed")
    return new Map()
  }
}

const PARECE_VILA = /\b(vilas?|vl|pnrs?|ajuricaba)\b|militar/

const chaveDoBairro = (nome: string) => semAcento(nome).trim().replace(/\s+/g, " ")

/**
 * O bairro que pode ir num aviso. Vila só para quem tem a mesma no perfil; na dúvida ("Vila da
 * Prata" é bairro comum) também fica de fora.
 */
export function bairroParaQuemLe(bairro: string | null, meuBairro: string | null): string | null {
  const nome = bairro?.trim() ?? ""
  if (nome === "") return null
  const chave = chaveDoBairro(nome)
  if (!PARECE_VILA.test(chave)) return nome
  return meuBairro !== null && chaveDoBairro(meuBairro) === chave ? nome : null
}

/** Quem mora na vila vê primeiro os dela e, entre iguais, os que uma família já indicou. */
export function daVilaPrimeiro<T>(
  itens: readonly T[],
  marcas: MarcasDaVila,
  idDe: (item: T) => string,
  indicado: (item: T) => boolean = () => false,
): readonly T[] {
  if (marcas.size === 0) return itens
  const nota = (item: T) => (marcas.has(idDe(item)) ? 2 : 0) + (indicado(item) ? 1 : 0)
  return [...itens].sort((a, b) => nota(b) - nota(a))
}

/** O campo `vila` só existe na resposta de quem pode ler a marca. */
export function campoDaVila(marcas: MarcasDaVila, id: string | null): { vila?: VinculoComAVila } {
  const vila = id === null ? undefined : marcas.get(id)
  return vila === undefined ? {} : { vila }
}
