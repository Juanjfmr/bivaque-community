import { PROVIDER_CATEGORY_LABELS, type ProviderCategory } from "@bivaque/domain"
import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  conferirPorta,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
  respostaIndisponivel,
} from "../../../../../lib/app-api/rota-do-app"
import { clientePublico } from "../../../../../lib/providers/convite-prestador"
import { consumirLimiteDeIp, TOKEN_DA_INDICACAO } from "../_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Contexto = { params: Promise<{ token: string }> }

// V1-004 — o link de confirmação da indicação, aberto pelo PRÓPRIO profissional. O token de 32
// bytes é a credencial; o banco guarda só o digest.
//
// GET é a prévia e NÃO decide nada: lê pela RPC `read_professional_indication` (STABLE, o banco
// recusa escrita nela) e pode ser aberto quantas vezes for, sem conta. Mostra o nome, a categoria,
// a cidade e o telefone MASCARADO; nunca o número inteiro e nunca quem indicou. Token malformado,
// desconhecido, expirado (14 dias), já decidido ou de conta que indicou vetada: a MESMA resposta
// (404), sem oráculo.
//
// Só POST decide, e as duas decisões são diferentes:
// - recusar apaga a linha e vale sem sessão (só remove dado), por porta anônima explícita;
// - aceitar EXIGE sessão válida (401 sem credencial, com token inválido ou com cookie e Bearer em
//   conflito, nunca com queda para anônimo) e a conta que aceita fica registrada. O banco recusa
//   quem indicou (404 igual ao resto). O profissional confirma o número inteiro e o confirmado
//   vale mais que o indicado.
// Limite por IP nas duas pontas, por ROTA (falha fechado); a Data API tem o teto por pessoa.

const MENSAGEM_NAO_ENCONTRADA =
  "Este link não vale mais. Ele pode ter expirado ou já ter sido respondido."

const MENSAGEM_TELEFONE_INVALIDO = "Confira o telefone com DDD, por exemplo (92) 99999-0000."

function naoEncontrada(request: Request): NextResponse {
  return responder(
    request,
    { erro: "indicacao-nao-encontrada", mensagem: MENSAGEM_NAO_ENCONTRADA },
    404,
  )
}

function limiteRecusado(request: Request, veredito: "estourou" | "indisponivel"): NextResponse {
  return veredito === "estourou"
    ? responder(
        request,
        { erro: "limite", mensagem: "Muitas tentativas. Aguarde alguns minutos." },
        429,
      )
    : respostaIndisponivel(request)
}

export async function GET(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const { token } = await params
  if (!TOKEN_DA_INDICACAO.test(token)) return naoEncontrada(request)
  const limite = await consumirLimiteDeIp(request, "link")
  if (limite !== "liberado") return limiteRecusado(request, limite)
  try {
    const { data, error } = await clientePublico().rpc("read_professional_indication", {
      p_token: token,
    })
    if (error) throw error
    const linha = (data ?? [])[0] as
      | {
          display_name: string
          category: ProviderCategory
          city_name: string
          phone_masked: string
        }
      | undefined
    if (linha === undefined) return naoEncontrada(request)
    return responder(
      request,
      {
        indicacao: {
          nome: linha.display_name,
          categoria: linha.category,
          categoriaNome: PROVIDER_CATEGORY_LABELS[linha.category],
          cidade: linha.city_name,
          telefoneMascarado: linha.phone_masked,
        },
      },
      200,
    )
  } catch {
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export async function POST(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const { token } = await params
  if (!TOKEN_DA_INDICACAO.test(token)) return naoEncontrada(request)
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const lido = await lerCorpoJson(request, 1024)
  if (!lido.ok) return responder(request, { erro: "dados-invalidos" }, 400)
  const decisao = lido.corpo["decisao"]
  if (decisao !== "aceitar" && decisao !== "recusar") {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  return decisao === "recusar" ? recusar(request, token) : aceitar(request, token, lido.corpo)
}

// Recusar: porta anônima explícita. Não resolve sessão: quem recusa só apaga dado de terceiro.
async function recusar(request: NextRequest, token: string): Promise<NextResponse> {
  const porta = conferirPorta(request, "cookie")
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const limite = await consumirLimiteDeIp(request, "link")
  if (limite !== "liberado") return limiteRecusado(request, limite)
  try {
    const { data, error } = await clientePublico().rpc("refuse_professional_indication", {
      p_token: token,
    })
    if (error) throw error
    if (data === "refused") return responder(request, { decisao: "recusada" }, 200)
    return naoEncontrada(request)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

// Aceitar: sessão obrigatória (nada de queda para anônimo) e CSRF da escrita.
async function aceitar(
  request: NextRequest,
  token: string,
  corpo: Record<string, unknown>,
): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const telefone = typeof corpo["telefone"] === "string" ? corpo["telefone"].trim() : ""
  if (telefone.length < 8 || telefone.length > 24) {
    return responder(
      request,
      { erro: "telefone-invalido", mensagem: MENSAGEM_TELEFONE_INVALIDO },
      400,
    )
  }
  const limite = await consumirLimiteDeIp(request, "link")
  if (limite !== "liberado") return limiteRecusado(request, limite)
  try {
    const { data, error } = await auth.sessao.cliente.rpc("accept_professional_indication", {
      p_token: token,
      p_phone_confirmed: telefone,
    })
    if (error) {
      if (error.code === "22023") {
        return responder(
          request,
          { erro: "telefone-invalido", mensagem: MENSAGEM_TELEFONE_INVALIDO },
          400,
        )
      }
      if (error.code === "42501") {
        return responder(
          request,
          { erro: "conta-sem-escrita", mensagem: "Sua conta não pode aceitar indicações agora." },
          403,
        )
      }
      throw error
    }
    if (data === "accepted") return responder(request, { decisao: "aceita" }, 200)
    return naoEncontrada(request)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
