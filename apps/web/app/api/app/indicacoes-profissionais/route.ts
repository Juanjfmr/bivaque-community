import {
  PROVIDER_CATEGORIES,
  PROVIDER_CATEGORY_LABELS,
  type ProviderCategory,
} from "@bivaque/domain"
import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../lib/app-api/rota-do-app"
import { validateCategory } from "../../../../lib/providers/showcase"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// V1-004 — indicar um profissional da cidade, com consentimento do próprio profissional.
//
// POST cria a indicação pela RPC `create_professional_indication` (SECURITY DEFINER, identidade só
// do JWT): a cidade é a do membro que indica e nunca vem do corpo. A resposta traz o caminho do
// link UMA vez, com o token em claro; o banco guarda só o digest e a rota não registra o token.
// GET devolve só "aguardando confirmação" (id e categoria): nem quem indicou lê nome, telefone ou
// data do pendente. O telefone de terceiro só vira público depois que o profissional aceita no link.

const MENSAGENS = {
  "dados-invalidos":
    "Confira o nome (2 a 80 letras), o telefone com DDD e a categoria do profissional.",
  "sem-cidade": "Só membros ativos de uma cidade podem indicar um profissional.",
  "conta-sem-escrita": "Sua conta não pode indicar profissionais agora.",
  limite: "Você já tem cinco indicações aguardando confirmação. Retire uma para indicar outra.",
} as const

type LinhaDaLista = { id: string; category: ProviderCategory; status: string }
type LinhaDaCriacao = { id: string; token: string }

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  try {
    const { data, error } = await auth.sessao.cliente.rpc("list_my_professional_indications")
    if (error) throw error
    const pendentes = ((data ?? []) as LinhaDaLista[]).map((linha) => ({
      id: linha.id,
      categoria: linha.category,
      categoriaNome: PROVIDER_CATEGORY_LABELS[linha.category],
      estado: "aguardando-confirmacao" as const,
    }))
    return responder(
      request,
      {
        pendentes,
        categorias: PROVIDER_CATEGORIES.map((id) => ({ id, nome: PROVIDER_CATEGORY_LABELS[id] })),
      },
      200,
    )
  } catch {
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const lido = await lerCorpoJson(request)
  const nome = lido.ok && typeof lido.corpo["nome"] === "string" ? lido.corpo["nome"].trim() : ""
  const telefone =
    lido.ok && typeof lido.corpo["telefone"] === "string" ? lido.corpo["telefone"].trim() : ""
  const categoria =
    lido.ok && typeof lido.corpo["categoria"] === "string" ? lido.corpo["categoria"] : ""
  if (
    nome.length < 2 ||
    nome.length > 80 ||
    telefone.length < 8 ||
    telefone.length > 24 ||
    !validateCategory(categoria).ok
  ) {
    return responder(
      request,
      { erro: "dados-invalidos", mensagem: MENSAGENS["dados-invalidos"] },
      400,
    )
  }

  try {
    const { data, error } = await auth.sessao.cliente.rpc("create_professional_indication", {
      p_name: nome,
      p_phone: telefone,
      p_category: categoria as ProviderCategory,
    })
    if (error) {
      if (error.code === "22023")
        return responder(
          request,
          { erro: "dados-invalidos", mensagem: MENSAGENS["dados-invalidos"] },
          400,
        )
      if (error.code === "54000")
        return responder(request, { erro: "limite", mensagem: MENSAGENS.limite }, 429)
      if (error.code === "42501") {
        // Conta suspensa ou com exclusão pedida (veto) é outro caso que "sem cidade ativa".
        const pode = await auth.sessao.cliente.rpc("can_account_write_content")
        if (pode.error) throw pode.error
        const motivo = pode.data === false ? "conta-sem-escrita" : "sem-cidade"
        return responder(request, { erro: motivo, mensagem: MENSAGENS[motivo] }, 403)
      }
      throw error
    }
    const criada = ((data ?? []) as LinhaDaCriacao[])[0]
    if (criada === undefined) throw new Error("indicacao-sem-retorno")
    return responder(
      request,
      {
        indicacao: {
          id: criada.id,
          // O link vai à entrada do app, que abre a confirmação sem pedir conta.
          caminho: `/app/entrar?indicacao=${criada.token}`,
          estado: "aguardando-confirmacao",
        },
      },
      201,
    )
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
