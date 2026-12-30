import type { NextRequest, NextResponse } from "next/server"
import { ehNivelDoisNecessario, respostaNivelDois } from "../../../../../lib/app-api/nivel-dois"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
  type SessaoAutenticada,
} from "../../../../../lib/app-api/rota-do-app"
import { falhaDoNegocio, fichaDoDono } from "../../../../../lib/providers/app-negocio"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// F07 — "O que tem hoje?" do PRÓPRIO negócio: GET lê a última, PUT publica (e troca a que
// estava no ar), DELETE retira. Tudo com o cliente da SESSÃO; o id da ficha vem do banco,
// nunca do corpo, e é o banco que decide o dia, o limite e o texto sem telefone.

const TEXTO_INVALIDO =
  "Escreva de 5 a 80 letras sobre o que você tem hoje, sem telefone. As famílias chamam pelo botão."

async function ultimaOferta(client: SessaoAutenticada["cliente"], ficha: string) {
  const { data, error } = await client.rpc("read_own_day_offer", { p_provider_id: ficha })
  if (error) throw error
  const linha = data?.[0]
  return linha === undefined
    ? null
    : { texto: linha.body, preco: linha.price_text, noAr: linha.live }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  try {
    const client = auth.sessao.cliente
    const ficha = await fichaDoDono(client, auth.sessao.usuario.id)
    if (ficha === null) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
    return responder(request, { oferta: await ultimaOferta(client, ficha.id) }, 200)
  } catch {
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

type Oferta = Readonly<{ texto: string; preco: string }>

function ofertaDoCorpo(corpo: Record<string, unknown>): Oferta | null {
  if (Object.keys(corpo).some((chave) => chave !== "texto" && chave !== "preco")) return null
  const texto = corpo["texto"]
  const preco = corpo["preco"] ?? ""
  if (typeof texto !== "string" || typeof preco !== "string") return null
  const limpo = { texto: texto.trim(), preco: preco.trim() }
  const tamanho = [...limpo.texto].length
  return tamanho >= 5 && tamanho <= 80 && [...limpo.preco].length <= 20 ? limpo : null
}

/** `oferta: null` retira do ar. */
async function gravar(request: NextRequest, retirar: boolean): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  let oferta: Oferta | null = null
  if (!retirar) {
    const json = request.headers.get("content-type")?.toLowerCase().startsWith("application/json")
    const lido = json ? await lerCorpoJson(request) : null
    oferta = lido?.ok ? ofertaDoCorpo(lido.corpo) : null
    if (oferta === null)
      return responder(request, { erro: "dados-invalidos", mensagem: TEXTO_INVALIDO }, 400)
  }
  const client = auth.sessao.cliente
  try {
    const ficha = await fichaDoDono(client, auth.sessao.usuario.id)
    if (ficha === null) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
    const { error } =
      oferta === null
        ? await client.rpc("withdraw_day_offer", { p_provider_id: ficha.id })
        : await client.rpc("publish_day_offer", {
            p_provider_id: ficha.id,
            p_body: oferta.texto,
            p_price: oferta.preco,
          })
    if (error) {
      if (ehNivelDoisNecessario(error)) return respostaNivelDois(request)
      if (error.hint === "day_offer_limit")
        return responder(
          request,
          { erro: "limite-do-dia", mensagem: "Você já publicou dez vezes hoje. Volte amanhã." },
          409,
        )
      if (error.message === "day offer removed by moderation")
        return responder(
          request,
          {
            erro: "retirada-pela-moderacao",
            mensagem: "A moderação retirou o seu aviso de hoje. Amanhã você pode publicar de novo.",
          },
          409,
        )
      const falha = falhaDoNegocio(error.code)
      const mensagem = falha.erro === "dados-invalidos" ? TEXTO_INVALIDO : falha.mensagem
      return responder(request, { erro: falha.erro, mensagem }, falha.status)
    }
    return responder(request, { oferta: await ultimaOferta(client, ficha.id) }, 200)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function PUT(request: NextRequest): Promise<NextResponse> {
  return gravar(request, false)
}

export function DELETE(request: NextRequest): Promise<NextResponse> {
  return gravar(request, true)
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
