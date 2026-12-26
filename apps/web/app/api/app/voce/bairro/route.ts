import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../../lib/app-api/rota-do-app"
import { log } from "../../../../../lib/logger"
import { normalizarBairro } from "../../../../../lib/profile/bairro"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// O bairro do perfil é privado: a coluna não tem SELECT para a sessão, então a
// leitura sai da função do próprio perfil, e a escrita desliga
// `show_neighborhood` junto. Ninguém além da própria pessoa recebe este dado.

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const { data, error } = await auth.sessao.cliente.rpc("get_profile_neighborhood", {
    p_user_id: auth.sessao.usuario.id,
  })
  if (error) {
    log.error("voce bairro: read failed", { code: error.code })
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
  // O código do IBGE da cidade atual só abre a lista de bairros do formulário;
  // sem ele a pessoa ainda escreve o bairro, então a falha não derruba a leitura.
  const cidade = await auth.sessao.cliente
    .from("locality_memberships")
    .select("localities(ibge_code)")
    .eq("user_id", auth.sessao.usuario.id)
    .eq("kind", "current")
    .limit(1)
    .maybeSingle()
  return responder(
    request,
    {
      bairro: normalizarBairro(data),
      cidadeIbge: cidade.data?.localities?.ibge_code ?? null,
    },
    200,
  )
}

/** Corpo `{ bairro: string | null }`; `null` apaga. */
export async function PUT(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const lido = await lerCorpoJson(request)
  if (!lido.ok) return responder(request, { erro: "corpo-invalido" }, lido.status)
  const pedido = lido.corpo["bairro"]
  if (pedido !== null && typeof pedido !== "string") {
    return responder(request, { erro: "corpo-invalido" }, 400)
  }
  const bairro = pedido === null ? null : normalizarBairro(pedido)
  if (pedido !== null && bairro === null) {
    return responder(
      request,
      { erro: "dados-invalidos", mensagem: "Escreva o nome do bairro, sem CEP." },
      400,
    )
  }
  const { data, error } = await auth.sessao.cliente
    .from("profiles")
    .update({ neighborhood: bairro, show_neighborhood: false })
    .eq("user_id", auth.sessao.usuario.id)
    .select("user_id")
  if (error) {
    log.error("voce bairro: write failed", { code: error.code })
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
  if (data.length === 0) return responder(request, { erro: "sem-perfil" }, 404)
  return responder(request, { bairro }, 200)
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
