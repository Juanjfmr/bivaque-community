import type { NextRequest, NextResponse } from "next/server"
import { ehNivelDoisNecessario, respostaNivelDois } from "../../../../../lib/app-api/nivel-dois"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../../lib/app-api/rota-do-app"
import {
  atendimentoDaFicha,
  FORMAS_DE_PAGAMENTO,
  MODOS_DE_ATENDIMENTO,
} from "../../../../../lib/providers/app-atendimento"
import { falhaDoNegocio, fichaDoDono } from "../../../../../lib/providers/app-negocio"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// F07 — "Hoje não atendo", férias, como atende e pagamento do PRÓPRIO negócio.
//
// PATCH leva UMA mudança por vez, para um editor nunca regravar o que outro acabou de
// salvar. As RPCs rodam com o cliente da SESSÃO, sem `service_role`: derivam o dono de
// `auth.uid()` e aplicam o veto de conta e o nível 2. O id da ficha vem do banco, nunca
// do corpo. O dia de hoje é o da cidade do negócio e quem decide é o banco.

type Mudanca =
  | Readonly<{ tipo: "hoje"; fechado: boolean }>
  | Readonly<{ tipo: "ferias"; voltaEm: string | null }>
  | Readonly<{ tipo: "modos"; valores: string[] }>
  | Readonly<{ tipo: "pagamentos"; valores: string[] }>

function daLista(valor: unknown, lista: readonly string[]): string[] | null {
  if (!Array.isArray(valor) || valor.length > lista.length) return null
  if (!valor.every((item): item is string => typeof item === "string" && lista.includes(item)))
    return null
  return [...new Set(valor)]
}

function dataValida(valor: unknown): valor is string {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const data = new Date(`${valor}T12:00:00Z`)
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor
}

function mudancaDoCorpo(corpo: Record<string, unknown>): Mudanca | null {
  const chaves = Object.keys(corpo)
  if (chaves.length !== 1) return null
  switch (chaves[0]) {
    case "hojeNaoAtendo": {
      const fechado = corpo["hojeNaoAtendo"]
      return typeof fechado === "boolean" ? { tipo: "hoje", fechado } : null
    }
    case "voltaEm": {
      const voltaEm = corpo["voltaEm"]
      return voltaEm === null || dataValida(voltaEm) ? { tipo: "ferias", voltaEm } : null
    }
    case "modos": {
      const valores = daLista(corpo["modos"], MODOS_DE_ATENDIMENTO)
      return valores === null ? null : { tipo: "modos", valores }
    }
    case "pagamentos": {
      const valores = daLista(corpo["pagamentos"], FORMAS_DE_PAGAMENTO)
      return valores === null ? null : { tipo: "pagamentos", valores }
    }
    default:
      return null
  }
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
  const mudanca = lido.ok ? mudancaDoCorpo(lido.corpo) : null
  if (mudanca === null) return responder(request, { erro: "dados-invalidos" }, 400)

  const client = auth.sessao.cliente
  try {
    const ficha = await fichaDoDono(client, auth.sessao.usuario.id)
    if (ficha === null) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
    // Os tipos gerados não marcam argumento de RPC como nulo; o banco aceita.
    const nulo = null as unknown as string
    const { error } =
      mudanca.tipo === "hoje"
        ? await client.rpc("set_business_closed_today", {
            p_provider_id: ficha.id,
            p_closed: mudanca.fechado,
          })
        : mudanca.tipo === "ferias"
          ? await client.rpc("set_business_away", {
              p_provider_id: ficha.id,
              p_back_on: mudanca.voltaEm ?? nulo,
            })
          : await client.rpc("set_business_service_options", {
              p_provider_id: ficha.id,
              p_service_modes:
                mudanca.tipo === "modos" ? mudanca.valores : (nulo as unknown as string[]),
              p_payment_methods:
                mudanca.tipo === "pagamentos" ? mudanca.valores : (nulo as unknown as string[]),
            })
    if (error) {
      if (ehNivelDoisNecessario(error)) return respostaNivelDois(request)
      if (error.code === "22023" && mudanca.tipo === "ferias")
        return responder(
          request,
          { erro: "dados-invalidos", mensagem: "Escolha um dia de amanhã até daqui a seis meses." },
          400,
        )
      const falha = falhaDoNegocio(error.code)
      return falha.erro === "dados-invalidos"
        ? responder(request, { erro: "dados-invalidos" }, 400)
        : responder(request, { erro: falha.erro, mensagem: falha.mensagem }, falha.status)
    }
    return responder(request, { atendimento: await atendimentoDaFicha(client, ficha.id) }, 200)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
