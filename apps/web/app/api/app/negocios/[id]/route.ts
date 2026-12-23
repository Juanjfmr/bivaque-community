import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../../lib/app-api/rota-do-app"
import { cidadeDaSessao } from "../../../../../lib/locality/cidade-da-sessao"
import { contarIndicacoes } from "../../../../../lib/providers/app-indicacoes"
import {
  alcanceDaCidade,
  consultaNegocios,
  resumoDoNegocio,
} from "../../../../../lib/providers/app-negocios"
import { ehUuid } from "../../eventos/_comum"
import { detalhesDaFicha, servicosComPreco } from "../../negocio/_ficha"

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
    if (perfil.data === null) return responder(request, { erro: "negocio-nao-encontrado" }, 404)

    const [servicos, detalhes, fotos, contatos, favorito, indicacoes] = await Promise.all([
      servicosComPreco(client, id),
      detalhesDaFicha(client, id),
      client
        .from("provider_portfolio_photos")
        .select("photo_path,caption")
        .eq("provider_id", id)
        .order("position")
        .limit(1),
      client.rpc("get_provider_contact_phones", { p_provider_id: id }),
      client
        .from("provider_favorites")
        .select("provider_id")
        .eq("provider_id", id)
        .eq("user_id", auth.sessao.usuario.id)
        .maybeSingle(),
      contarIndicacoes(client, [id]),
    ])
    if (fotos.error) throw fotos.error
    if (contatos.error) throw contatos.error
    if (favorito.error) throw favorito.error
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
          ...resumoDoNegocio(perfil.data, indicacoes.get(id) ?? 0),
          cidade: cidade.nome,
          podePedir:
            perfil.data.owner_user_id !== null &&
            perfil.data.owner_user_id !== auth.sessao.usuario.id,
          instagram: perfil.data.instagram_handle,
          linkExterno: perfil.data.external_url,
          telefone: contatos.data?.[0]?.contact_phone ?? null,
          telefoneSecundario: contatos.data?.[0]?.secondary_phone ?? null,
          salvo: favorito.data !== null,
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
