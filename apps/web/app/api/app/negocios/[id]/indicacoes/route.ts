import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../../../lib/app-api/rota-do-app"
import { log } from "../../../../../../lib/logger"
import {
  clienteDeIndicacoes,
  minhaIndicacaoPublica,
  paginaPublica,
} from "../../../../../../lib/providers/app-indicacoes"
import { ehUuid } from "../../../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Contexto = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
  const depois = new URL(request.url).searchParams.get("depois")
  if (depois !== null && !ehUuid(depois))
    return responder(request, { erro: "dados-invalidos" }, 400)
  try {
    const [{ data, error }, chamada] = await Promise.all([
      clienteDeIndicacoes(auth.sessao.cliente).rpc("read_provider_referrals", {
        p_provider_id: id,
        ...(depois === null ? {} : { p_after: depois }),
      }),
      // Só a primeira página pergunta "Deu certo?"; sem resposta, a página não pergunta.
      depois === null
        ? auth.sessao.cliente.rpc("my_open_provider_call", { p_provider_id: id })
        : null,
    ])
    if (error?.code === "P0002") return responder(request, { erro: "negocio-nao-encontrado" }, 404)
    if (error) throw error
    if (chamada?.error) {
      log.error("app indicacoes: open call unreadable", { error: chamada.error.message })
    }
    return responder(
      request,
      { ...paginaPublica(data), ...(chamada === null ? {} : { chamou: chamada.data === true }) },
      200,
    )
  } catch {
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

async function escrever(
  request: NextRequest,
  { params }: Contexto,
  metodo: "POST" | "PATCH" | "DELETE",
) {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
  const cliente = clienteDeIndicacoes(auth.sessao.cliente)

  try {
    if (metodo === "DELETE") {
      const { data, error } = await cliente.rpc("withdraw_provider_referral", { p_provider_id: id })
      if (error) throw error
      if (!data) return responder(request, { erro: "indicacao-nao-encontrada" }, 404)
      return responder(request, { retirada: true }, 200)
    }

    if (
      request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
      "application/json"
    )
      return responder(request, { erro: "dados-invalidos" }, 400)
    const lido = await lerCorpoJson(request)
    if (!lido.ok) return responder(request, { erro: "dados-invalidos" }, lido.status)
    const nota = lido.corpo["nota"] ?? null
    const mostrarBairro = lido.corpo["mostrarBairro"]
    if (
      (nota !== null &&
        (typeof nota !== "string" || [...nota.trim()].length > 280 || nota.includes("\0"))) ||
      (mostrarBairro !== undefined && typeof mostrarBairro !== "boolean") ||
      (metodo === "PATCH" && (mostrarBairro === undefined || !("nota" in lido.corpo)))
    ) {
      return responder(
        request,
        { erro: "dados-invalidos", mensagem: "A nota pode ter até 280 caracteres." },
        400,
      )
    }

    const { data, error } = await cliente.rpc(
      metodo === "POST" ? "add_provider_referral" : "edit_provider_referral",
      {
        p_provider_id: id,
        p_body: nota?.trim() || null,
        p_show_neighborhood: mostrarBairro === true,
      },
    )
    if (error) throw error
    if (data === null) {
      return metodo === "PATCH"
        ? responder(request, { erro: "indicacao-nao-encontrada" }, 404)
        : responder(request, { erro: "escrita-indisponivel" }, 503)
    }
    return responder(
      request,
      { indicacao: minhaIndicacaoPublica(data) },
      metodo === "POST" ? 201 : 200,
    )
  } catch (falha) {
    const codigo = (falha as { code?: string } | null)?.code
    if (codigo === "P0002") return responder(request, { erro: "negocio-nao-encontrado" }, 404)
    if (codigo === "42501") return responder(request, { erro: "recusado" }, 403)
    if (codigo === "23505") return responder(request, { erro: "familia-ja-indicou" }, 409)
    if (codigo === "P4101") return responder(request, { erro: "indicacao-removida" }, 409)
    if (codigo === "55000") return responder(request, { erro: "nota-ocultada" }, 409)
    if (codigo === "54000") return responder(request, { erro: "limite" }, 429)
    if (codigo === "23514") return responder(request, { erro: "dados-invalidos" }, 400)
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function POST(request: NextRequest, contexto: Contexto) {
  return escrever(request, contexto, "POST")
}

export function PATCH(request: NextRequest, contexto: Contexto) {
  return escrever(request, contexto, "PATCH")
}

export function DELETE(request: NextRequest, contexto: Contexto) {
  return escrever(request, contexto, "DELETE")
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
