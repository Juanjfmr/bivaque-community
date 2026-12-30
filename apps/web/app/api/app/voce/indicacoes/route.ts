import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../../lib/app-api/rota-do-app"
import { log } from "../../../../../lib/logger"
import { clienteDeIndicacoes, indicacaoDaConta } from "../../../../../lib/providers/app-indicacoes"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** As indicações da própria pessoa; o banco deriva o dono da sessão. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const { data, error } = await clienteDeIndicacoes(auth.sessao.cliente).rpc(
    "list_my_provider_referrals",
  )
  if (error) {
    log.error("voce indicacoes: read failed", { code: error.code })
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
  return responder(request, { indicacoes: data.map(indicacaoDaConta) }, 200)
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
