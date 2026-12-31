import { type HorarioSemanal, lerHorarioSemanal } from "@bivaque/domain"
import type { NextRequest, NextResponse } from "next/server"
import type { Json } from "supabase/database.generated"
import { ehNivelDoisNecessario, respostaNivelDois } from "../../../../../lib/app-api/nivel-dois"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../../lib/app-api/rota-do-app"
import { falhaDoNegocio, fichaDoDono } from "../../../../../lib/providers/app-negocio"
import { detalhesDaFicha } from "../_ficha"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// V1-003 — horário e bairros atendidos da ficha do PRÓPRIO negócio.
//
// PATCH grava pela RPC `set_business_page_details` com o cliente da SESSÃO, sem
// `service_role`: a RPC é `security definer`, deriva o dono de `auth.uid()`, aplica o veto
// de conta suspensa e vale para o membro e para o prestador civil. O id da ficha vem do
// banco (a ficha de quem chama), nunca do corpo. A normalização final (espaços, repetidos,
// caixa) é do banco; aqui só se recusa cedo o que ele recusaria.

const MENSAGEM_INVALIDA =
  "Informe um horário de até 240 caracteres e até 20 bairros de 2 a 60 caracteres."

/** `semana` ausente mantém o que está gravado; `null` apaga. */
type Detalhes = { horario: string | null; bairros: string[]; semana?: HorarioSemanal | null }

function detalhesDoCorpo(corpo: Record<string, unknown>): Detalhes | null {
  const bruto = corpo["horario"] ?? null
  const bairros = corpo["bairros"]
  if (bruto !== null && typeof bruto !== "string") return null
  if (!Array.isArray(bairros) || bairros.length > 100) return null
  if (!bairros.every((item): item is string => typeof item === "string")) return null
  const horario = bruto === null ? null : bruto.trim() || null
  if (horario !== null && horario.length > 240) return null
  const limpos = bairros
    .map((item) => item.trim().replace(/\s+/g, " "))
    .filter((item) => item !== "")
  if (limpos.some((item) => item.length < 2 || item.length > 60)) return null
  if (new Set(limpos.map((item) => item.toLowerCase())).size > 20) return null
  if (!("semana" in corpo)) return { horario, bairros: limpos }
  const semana = lerHorarioSemanal(corpo["semana"])
  return semana === undefined ? null : { horario, bairros: limpos, semana }
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const lido = await lerCorpoJson(request)
  const dados = lido.ok ? detalhesDoCorpo(lido.corpo) : null
  if (dados === null)
    return responder(request, { erro: "dados-invalidos", mensagem: MENSAGEM_INVALIDA }, 400)

  const client = auth.sessao.cliente
  try {
    const ficha = await fichaDoDono(client, auth.sessao.usuario.id)
    if (ficha === null) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
    const { error } = await client.rpc("set_business_page_details", {
      p_provider_id: ficha.id,
      p_opening_hours: dados.horario as string,
      p_neighborhoods: dados.bairros,
    })
    // Só grava a semana depois que o resto passou.
    const { error: erroDaSemana } =
      error || dados.semana === undefined
        ? { error: null }
        : await client.rpc("set_provider_weekly_hours", {
            p_provider_id: ficha.id,
            p_hours: dados.semana as Json,
          })
    const recusa = error ?? erroDaSemana
    if (recusa) {
      if (ehNivelDoisNecessario(recusa)) return respostaNivelDois(request)
      if (recusa.code === "22023")
        return responder(request, { erro: "dados-invalidos", mensagem: MENSAGEM_INVALIDA }, 400)
      const falha = falhaDoNegocio(recusa.code)
      return responder(request, { erro: falha.erro, mensagem: falha.mensagem }, falha.status)
    }
    return responder(request, { detalhes: await detalhesDaFicha(client, ficha.id) }, 200)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
