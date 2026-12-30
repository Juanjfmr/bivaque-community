import type { NextRequest, NextResponse } from "next/server"
import { conferirEscrita, exigirSessao, responder } from "../../../../../lib/app-api/rota-do-app"
import { apagarObjetos } from "../../../../../lib/listings/gravar-fotos"
import { log } from "../../../../../lib/logger"
import { ehUuid, interpretarErroDoBanco } from "../_comum"

/**
 * Excluir o próprio desapego. Fotos, salvos e lembretes caem com a linha
 * (`on delete cascade`); os arquivos das fotos saem depois, só com a exclusão
 * confirmada. Anúncio alheio e inexistente dão o mesmo 404. O que a moderação
 * ocultou o banco não deixa apagar (42501). Imóvel não entra por aqui.
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
  const userId = auth.sessao.usuario.id
  try {
    const client = auth.sessao.cliente
    const dono = await client
      .from("listings")
      .select("id,listing_photos(path)")
      .eq("id", id)
      .eq("owner_user_id", userId)
      .eq("kind", "item")
      .maybeSingle()
    if (dono.error) throw dono.error
    if (dono.data === null) return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
    const { data, error } = await client
      .from("listings")
      .delete()
      .eq("id", id)
      .eq("owner_user_id", userId)
      .select("id")
    if (error) {
      const falha = interpretarErroDoBanco(error.code, {
        recusado: "Este anúncio está em análise e não pode ser excluído.",
        dados: "Não foi possível excluir este anúncio.",
      })
      if (falha.status !== 503) return responder(request, falha.corpo, falha.status)
      throw error
    }
    if (data.length === 0) return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
    await apagarObjetos(
      dono.data.listing_photos.map((foto) => foto.path).filter((path) => path.startsWith(`${id}/`)),
      "fotos do anúncio excluído",
    )
    return responder(request, { removido: true }, 200)
  } catch (error) {
    log.error("app mercado: delete failed", {
      error: error instanceof Error ? error.message : "unknown",
      userId,
    })
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}
