import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { VERSAO_DO_FLUXO } from "./entry-progresso"

/**
 * Marcadores legados escritos só por rotas do servidor (N-1 do ENTRA-001).
 * Não são passos da entrada v3: o GET os lê e os mapeia para o passo novo.
 * A união é local de propósito — um `Extract<EtapaDoFluxo, ...>` viraria `never`
 * quando a lista de passos encurtou, quebrando rotas fora do escopo deste lote.
 */
type EtapaLegada = "interesses" | "combinado" | "avisos"

/**
 * Avança o marcador do rascunho depois de uma etapa do fim da entrada.
 *
 * Depois do provisionamento o app não escreve mais o rascunho (o PUT responde
 * 409 a quem tem vínculo). As etapas que só existem no servidor — interesses e
 * combinado — avançam o marcador por aqui, com o id da SESSÃO, para a retomada
 * cair na etapa certa em vez de repetir as anteriores.
 */
export async function avancarMarcador(
  cliente: SupabaseClient<Database>,
  userId: string,
  etapa: EtapaLegada,
): Promise<boolean> {
  const { error } = await cliente.from("entry_progress").upsert(
    {
      user_id: userId,
      versao: VERSAO_DO_FLUXO,
      etapa,
      estado: {},
    },
    { onConflict: "user_id" },
  )
  return !error
}
