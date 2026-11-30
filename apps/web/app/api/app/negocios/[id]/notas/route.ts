import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../../../lib/app-api/rota-do-app"
import { ehUuid } from "../../../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Contexto = { params: Promise<{ id: string }> }

// V1-003 — notas datadas da vizinhança sobre um negócio.
//
// GET lê pela RPC `list_provider_neighbor_notes` e POST grava pela RPC
// `add_provider_neighbor_note` (SECURITY INVOKER), os dois com o cliente da SESSÃO sob RLS e
// sem `service_role`. A cidade da nota é a do negócio e o autor é a sessão: ambos são
// derivados no banco, e o corpo só traz o texto. A resposta nunca carrega o autor; `minha`
// diz só se a nota é de quem lê, para ela poder apagá-la. A nota é anônima também contra
// bloqueio (nenhum filtro de bloqueio na leitura: seria oráculo de autoria); a defesa é a
// denúncia. A RLS decide quem lê e quem escreve (mesma cidade, membro ativo para escrever,
// sem o dono do negócio, conta sem veto); uma falha de leitura é 503, nunca uma lista vazia.
// A paginação usa cursor opaco (`depois` = id da última nota); a nota de outra pessoa vem só
// com a data (o banco entrega o meio-dia do dia), nunca com a hora.

const PAGINA = 20
const MENSAGEM_TEXTO = "Escreva uma nota de 3 a 500 caracteres."

type LinhaDaNota = { id: string; body: string; created_at: string; is_mine: boolean }

function notaDe(linha: LinhaDaNota) {
  return {
    id: linha.id,
    texto: linha.body,
    criadaEm: linha.created_at,
    minha: linha.is_mine,
  }
}

export async function GET(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
  const depois = new URL(request.url).searchParams.get("depois")
  if (depois !== null && !ehUuid(depois))
    return responder(request, { erro: "dados-invalidos" }, 400)
  try {
    const { data, error } = await auth.sessao.cliente.rpc("list_provider_neighbor_notes", {
      p_provider_id: id,
      p_limit: PAGINA + 1,
      ...(depois === null ? {} : { p_after: depois }),
    })
    if (error) throw error
    const linhas = (data ?? []) as LinhaDaNota[]
    const pagina = linhas.slice(0, PAGINA)
    return responder(
      request,
      {
        notas: pagina.map(notaDe),
        proximo: linhas.length > PAGINA ? (pagina.at(-1)?.id ?? null) : null,
      },
      200,
    )
  } catch {
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export async function POST(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const lido = await lerCorpoJson(request)
  const bruto = lido.ok ? lido.corpo["texto"] : undefined
  const texto = typeof bruto === "string" ? bruto.trim() : ""
  if (texto.length < 3 || texto.length > 500)
    return responder(request, { erro: "dados-invalidos", mensagem: MENSAGEM_TEXTO }, 400)

  try {
    // Só o texto e a ficha: sem cidade, sem autor (o banco não aceita nenhum dos dois do cliente).
    const { data, error } = await auth.sessao.cliente.rpc("add_provider_neighbor_note", {
      p_provider_id: id,
      p_body: texto,
    })
    if (error) {
      if (error.code === "42501") {
        // Conta suspensa ou com exclusão pedida (veto de escrita) é outro caso que "não é da
        // cidade do negócio": a RPC de autoverificação separa os dois, como na remoção.
        const pode = await auth.sessao.cliente.rpc("can_account_write_content")
        if (pode.error) throw pode.error
        if (pode.data === false)
          return responder(
            request,
            { erro: "recusado", mensagem: "Sua conta não pode escrever notas agora." },
            403,
          )
        return responder(
          request,
          {
            erro: "recusado",
            mensagem:
              "Só membros ativos da cidade do negócio podem deixar uma nota, e o responsável não pode comentar a própria ficha.",
          },
          403,
        )
      }
      if (error.code === "54000")
        return responder(
          request,
          {
            erro: "limite",
            mensagem: error.message.includes("today")
              ? "Você já deixou muitas notas hoje. Tente de novo amanhã."
              : "Você já deixou três notas neste negócio. Apague uma para escrever outra.",
          },
          429,
        )
      if (error.code === "23514")
        return responder(request, { erro: "dados-invalidos", mensagem: MENSAGEM_TEXTO }, 400)
      throw error
    }
    const gravada = ((data ?? []) as Omit<LinhaDaNota, "is_mine">[])[0]
    if (gravada === undefined) throw new Error("nota-sem-retorno")
    return responder(request, { nota: notaDe({ ...gravada, is_mine: true }) }, 201)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
