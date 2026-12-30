import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../../lib/app-api/rota-do-app"
import { cidadeDaSessao } from "../../../../../lib/locality/cidade-da-sessao"
import { log } from "../../../../../lib/logger"
import { primeirasFotos } from "../../../../../lib/providers/app-negocios-fotos"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// F04 — "Perguntas que sempre voltam". O banco escolhe entre as perguntas reais da
// cidade da sessão (`list_recurring_questions`); aqui só entra a foto do negócio citado.
export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  try {
    const client = auth.sessao.cliente
    const cidade = await cidadeDaSessao(client, auth.sessao.usuario.id)
    if (cidade === null) return responder(request, { perguntas: [] }, 200)
    const { data, error } = await client.rpc("list_recurring_questions", {
      p_locality_id: cidade.id,
    })
    if (error) throw error
    const linhas = data ?? []
    const citados = [...new Set(linhas.flatMap((linha) => linha.business_id ?? []))]
    // Foto que não assina some do cartão; nunca derruba a lista.
    const fotos = await primeirasFotos(client, citados).catch(() => {
      log.error("app_recurring_questions_photos_failed")
      return new Map<string, string>()
    })
    return responder(
      request,
      {
        perguntas: linhas.map((linha) => ({
          id: linha.id,
          titulo: linha.title,
          respostas: linha.reply_count,
          resumo: linha.has_summary,
          negocios: linha.business_count,
          negocio: linha.business_id
            ? {
                id: linha.business_id,
                nome: linha.business_name,
                categoria: linha.business_category,
                foto: fotos.get(linha.business_id) ?? null,
              }
            : null,
        })),
      },
      200,
    )
  } catch (falha) {
    log.error("app perguntas: recorrentes indisponiveis", {
      error: falha instanceof Error ? falha.message : "unknown",
    })
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
