import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../../lib/app-api/rota-do-app"
import { cidadeDaSessao } from "../../../../../lib/locality/cidade-da-sessao"
import {
  alcanceDaCidade,
  consultaNegocios,
  resumoDoNegocio,
} from "../../../../../lib/providers/app-negocios"
import { ehUuid } from "../../eventos/_comum"
import { detalhesDaFicha, servicosComPreco } from "../../negocio/_ficha"
import { indicadoDaCidade } from "../_indicados"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Contexto = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: Contexto): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
  try {
    const client = auth.sessao.cliente
    const cidade = await cidadeDaSessao(client, auth.sessao.usuario.id)
    if (cidade === null) return responder(request, { erro: "sem-cidade" }, 403)
    const alcance = await alcanceDaCidade(client, cidade.id)
    const perfil = await consultaNegocios(client, alcance).eq("id", id).maybeSingle()
    if (perfil.error) throw perfil.error
    if (perfil.data === null) {
      // V1-004: a ficha indicada (aceita pelo profissional) não tem dono, serviço, horário nem nota.
      const indicado = await indicadoDaCidade(client, cidade, id)
      if (indicado === null) return responder(request, { erro: "negocio-nao-encontrado" }, 404)
      return responder(request, { negocio: indicado }, 200)
    }

    const [servicos, detalhes, fotos] = await Promise.all([
      servicosComPreco(client, id),
      detalhesDaFicha(client, id),
      client
        .from("provider_portfolio_photos")
        .select("photo_path,caption")
        .eq("provider_id", id)
        .order("position")
        .limit(1),
    ])
    if (fotos.error) throw fotos.error
    const primeiraFoto = fotos.data?.[0]
    let foto: string | null = null
    if (primeiraFoto !== undefined) {
      const assinada = await client.storage
        .from("provider-photos")
        .createSignedUrl(primeiraFoto.photo_path, 300)
      if (assinada.error || !assinada.data?.signedUrl) throw new Error("Mídia indisponível")
      foto = assinada.data.signedUrl
    }
    return responder(
      request,
      {
        negocio: {
          ...resumoDoNegocio(perfil.data),
          cidade: cidade.nome,
          indicado: false,
          telefone: null,
          minha: perfil.data.owner_user_id === auth.sessao.usuario.id,
          podePedir: perfil.data.owner_user_id !== auth.sessao.usuario.id,
          servicos,
          horario: detalhes.horario,
          bairros: detalhes.bairros,
          foto,
          fotoDescricao: primeiraFoto?.caption ?? null,
        },
      },
      200,
    )
  } catch {
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
