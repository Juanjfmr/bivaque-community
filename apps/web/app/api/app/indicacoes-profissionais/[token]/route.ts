import { PROVIDER_CATEGORY_LABELS, type ProviderCategory } from "@bivaque/domain"
import type { NextRequest, NextResponse } from "next/server"
import {
  conferirPorta,
  lerCorpoJson,
  opcoesDoApp,
  responder,
  respostaIndisponivel,
  sessaoOpcional,
} from "../../../../../lib/app-api/rota-do-app"
import { clientePublico } from "../../../../../lib/providers/convite-prestador"
import { consumirLimiteDeIp, TOKEN_DA_INDICACAO } from "../_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Contexto = { params: Promise<{ token: string }> }

// V1-004 — o link de confirmação da indicação, aberto pelo PRÓPRIO profissional (que ainda não
// tem conta). O token de 32 bytes é a credencial; o banco guarda só o digest.
//
// GET é a prévia e NÃO decide nada: lê pela RPC `read_professional_indication` (STABLE, o banco
// recusa escrita nela) e pode ser aberto quantas vezes for. Só POST decide: aceitar cria ou liga
// a ficha na cidade; recusar apaga a linha. Token malformado, desconhecido, expirado (14 dias),
// já decidido ou de conta que indicou vetada: a MESMA resposta (404), sem oráculo.
//
// A prévia mostra ao profissional o próprio nome, a categoria e a cidade; nunca o telefone e nunca
// quem indicou. Limite por IP nas duas pontas (falha fechado). O POST passa pela porta do app
// (origem na lista e cabeçalho do app) mesmo sem sessão; quando há sessão ela entra, e quem
// indicou não decide a própria indicação (403).

const MENSAGEM_NAO_ENCONTRADA =
  "Este link não vale mais. Ele pode ter expirado ou já ter sido respondido."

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
      | { display_name: string; category: ProviderCategory; city_name: string }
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
        },
      },
      200,
    )
  } catch {
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export async function POST(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const porta = conferirPorta(request, "cookie")
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { token } = await params
  if (!TOKEN_DA_INDICACAO.test(token)) return naoEncontrada(request)
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const lido = await lerCorpoJson(request, 1024)
  const decisao = lido.ok ? lido.corpo["decisao"] : undefined
  if (decisao !== "aceitar" && decisao !== "recusar") {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const limite = await consumirLimiteDeIp(request, "link")
  if (limite !== "liberado") return limiteRecusado(request, limite)

  const sessao = await sessaoOpcional(request)
  if (sessao.estado === "indisponivel") return respostaIndisponivel(request)
  try {
    // Com sessão, o banco sabe quem decide (e recusa quem indicou); sem sessão, o token basta.
    const cliente = sessao.estado === "autenticada" ? sessao.sessao.cliente : clientePublico()
    const { data, error } = await cliente.rpc("decide_professional_indication", {
      p_token: token,
      p_accept: decisao === "aceitar",
    })
    if (error) {
      if (error.code === "42501") {
        return responder(
          request,
          {
            erro: "propria-indicacao",
            mensagem: "Quem indicou não responde pelo profissional. Envie o link a ele.",
          },
          403,
        )
      }
      throw error
    }
    if (data === "accepted") return responder(request, { decisao: "aceita" }, 200)
    if (data === "refused") return responder(request, { decisao: "recusada" }, 200)
    return naoEncontrada(request)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
