import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
  respostaIndisponivel,
} from "../../../../../../lib/app-api/rota-do-app"
import { ehUuid } from "../../../eventos/_comum"
import { consumirLimiteDeIp } from "../../../indicacoes-profissionais/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Contexto = { params: Promise<{ id: string }> }

// V1-004 — "É seu negócio? Assumir ou remover", em toda ficha pública.
//
// POST grava o pedido pela RPC `request_business_claim` (identidade só do JWT) depois do limite por
// IP. A resposta é SEMPRE a mesma 202, com ou sem dono, com ficha visível ou não, pedido novo ou
// repetido: a rota não revela se o negócio tem dono nem se ele existe. Só o teto de pedidos
// abertos da pessoa (429) e o veto da conta (403) respondem diferente, e nenhum depende do negócio.
// O pedido não muda a ficha: é a fila do operador que decide.

const MENSAGEM_RECEBIDA = "Recebemos o seu pedido. A equipe do Bivaque confere e responde por aqui."

export async function POST(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "dados-invalidos" }, 400)
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const lido = await lerCorpoJson(request, 4 * 1024)
  const tipo = lido.ok ? lido.corpo["tipo"] : undefined
  const contato =
    lido.ok && typeof lido.corpo["contato"] === "string" ? lido.corpo["contato"].trim() : ""
  const mensagem =
    lido.ok && typeof lido.corpo["mensagem"] === "string" ? lido.corpo["mensagem"].trim() : ""
  if (
    (tipo !== "assumir" && tipo !== "remover") ||
    (contato !== "" && (contato.length < 3 || contato.length > 120)) ||
    mensagem.length > 500
  ) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }

  const limite = await consumirLimiteDeIp(request, "assumir")
  if (limite === "estourou") {
    return responder(
      request,
      { erro: "limite", mensagem: "Muitos pedidos em pouco tempo. Tente de novo mais tarde." },
      429,
    )
  }
  if (limite === "indisponivel") return respostaIndisponivel(request)

  try {
    const { error } = await auth.sessao.cliente.rpc("request_business_claim", {
      p_business_id: id,
      p_kind: tipo === "assumir" ? "claim" : "remove",
      ...(contato === "" ? {} : { p_contact: contato }),
      ...(mensagem === "" ? {} : { p_message: mensagem }),
    })
    if (error) {
      if (error.code === "42501")
        return responder(
          request,
          { erro: "recusado", mensagem: "Sua conta não pode fazer pedidos agora." },
          403,
        )
      if (error.code === "54000")
        return responder(
          request,
          {
            erro: "limite",
            mensagem: "Você já tem cinco pedidos em análise. Aguarde a resposta da equipe.",
          },
          429,
        )
      if (error.code === "22023") return responder(request, { erro: "dados-invalidos" }, 400)
      throw error
    }
    return responder(request, { recebido: true, mensagem: MENSAGEM_RECEBIDA }, 202)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
