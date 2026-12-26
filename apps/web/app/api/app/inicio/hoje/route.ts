import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../../lib/app-api/rota-do-app"
import { cidadeDaSessao } from "../../../../../lib/locality/cidade-da-sessao"
import { log } from "../../../../../lib/logger"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// F02 — "O que tem hoje" da cidade da sessão. O banco decide o que está no ar, quem vê e a
// ordem (`list_day_offers`); telefone nunca passa por aqui.
export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  try {
    const client = auth.sessao.cliente
    const cidade = await cidadeDaSessao(client, auth.sessao.usuario.id)
    if (cidade === null) return responder(request, { ofertas: [] }, 200)
    const { data, error } = await client.rpc("list_day_offers", { p_locality_id: cidade.id })
    if (error) throw error
    return responder(
      request,
      {
        ofertas: (data ?? []).map((linha) => ({
          id: linha.id,
          negocio: linha.provider_id,
          nome: linha.display_name,
          bairro: linha.neighborhood,
          texto: linha.body,
          preco: linha.price_text,
          minha: linha.mine,
        })),
      },
      200,
    )
  } catch (falha) {
    log.error("app inicio: ofertas de hoje indisponiveis", {
      error: falha instanceof Error ? falha.message : "unknown",
    })
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
