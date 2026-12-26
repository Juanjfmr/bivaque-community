import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../../lib/app-api/rota-do-app"
import { filtroNaLista } from "../../../../../lib/listings/prazo"
import { cidadeDaSessao } from "../../../../../lib/locality/cidade-da-sessao"
import { log } from "../../../../../lib/logger"
import { fotosDeCapa } from "../../mercado/_comum"
import { nomesDeAutores } from "../../perguntas/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// F02 — "Desde a sua última visita". O instante da visita vem do aparelho em
// `?desde=` e não é gravado nem registrado no log: o servidor não sabe quando
// cada pessoa entrou. Tudo é lido com o cliente da sessão, sob RLS.

const DATA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/
const DIAS_MAXIMOS = 60

/** O instante pedido, limitado a 60 dias; `null` se não é data ou está no futuro. */
function lerDesde(valor: string | null, agora: number): string | null {
  if (valor === null || !DATA_ISO.test(valor)) return null
  const instante = Date.parse(valor)
  if (Number.isNaN(instante) || instante > agora + 60_000) return null
  return new Date(Math.max(instante, agora - DIAS_MAXIMOS * 86_400_000)).toISOString()
}

const semCaixa = (texto: string) => texto.trim().toLocaleLowerCase("pt-BR")

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const desde = lerDesde(new URL(request.url).searchParams.get("desde"), Date.now())
  if (desde === null) return responder(request, { erro: "parametro-invalido" }, 400)
  try {
    const client = auth.sessao.cliente
    const userId = auth.sessao.usuario.id
    const cidade = await cidadeDaSessao(client, userId)
    if (cidade === null) return responder(request, { erro: "sem-cidade" }, 403)
    const [resposta, anuncios, bairro] = await Promise.all([
      client.rpc("latest_question_news", { p_locality_id: cidade.id, p_since: desde }),
      client
        .from("listings")
        .select("id,title,price_cents,neighborhood,listing_photos(path,position)")
        .eq("locality_id", cidade.id)
        .eq("status", "active")
        .eq("kind", "item")
        .neq("owner_user_id", userId)
        .gt("created_at", desde)
        .or(filtroNaLista())
        .order("created_at", { ascending: false })
        .limit(20),
      client.rpc("get_profile_neighborhood", { p_user_id: userId }),
    ])
    if (resposta.error) throw resposta.error
    if (anuncios.error) throw anuncios.error

    // Sem o bairro (ausente ou leitura falha), vale o anúncio mais novo da cidade.
    const meuBairro = typeof bairro.data === "string" ? semCaixa(bairro.data) : ""
    const perto = anuncios.data.find(
      (linha) => meuBairro !== "" && semCaixa(linha.neighborhood ?? "") === meuBairro,
    )
    const anuncio = perto ?? anuncios.data[0]
    const nova = resposta.data[0]
    const [nomes, fotos] = await Promise.all([
      nomesDeAutores(client, nova ? [nova.author_id] : []),
      anuncio
        ? fotosDeCapa(client, [anuncio]).catch(() => new Map<string, string | null>())
        : new Map<string, string | null>(),
    ])
    return responder(
      request,
      {
        pergunta: nova
          ? {
              id: nova.request_id,
              resposta: nova.reply_id,
              titulo: nova.title,
              motivo: nova.reason,
              autor: nomes.get(nova.author_id) ?? "",
            }
          : null,
        desapego: anuncio
          ? {
              id: anuncio.id,
              titulo: anuncio.title,
              precoCentavos: anuncio.price_cents,
              bairro: anuncio.neighborhood,
              perto: perto !== undefined,
              foto: fotos.get(anuncio.id) ?? null,
            }
          : null,
      },
      200,
    )
  } catch (falha) {
    log.error("app inicio: novidades indisponiveis", {
      error: falha instanceof Error ? falha.message : "unknown",
    })
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
