import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../../lib/app-api/rota-do-app"
import { signPhotoPaths } from "../../../../../lib/listings/queries"
import { log } from "../../../../../lib/logger"
import {
  type AnuncioBruto,
  baseDoAnuncio,
  ehUuid,
  retiradaEPrazoDoAnuncio,
  SELECT_ANUNCIO,
} from "../_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Context = { params: Promise<{ id: string }> }

export { PATCH } from "./_editar"
export { DELETE } from "./_excluir"

// O detalhe lê o anúncio pela RLS (`private.can_read_listing`): o que não é
// visível volta como 404, nunca 403 — a resposta não entrega a existência.
// O endereço sai só no nível que o anunciante escolheu divulgar (ADR de
// localização): `listings.address` é `null` quando a escolha foi o bairro.

export async function GET(request: NextRequest, { params }: Context): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
  const userId = auth.sessao.usuario.id
  try {
    const client = auth.sessao.cliente
    const result = await client.from("listings").select(SELECT_ANUNCIO).eq("id", id).maybeSingle()
    if (result.error) throw result.error
    if (result.data === null) return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
    const row = result.data as unknown as AnuncioBruto

    const [perfil, salvo] = await Promise.all([
      client.from("profiles").select("display_name").eq("user_id", row.owner_user_id).maybeSingle(),
      client
        .from("listing_saves")
        .select("listing_id")
        .eq("listing_id", id)
        .eq("user_id", userId)
        .maybeSingle(),
    ])
    if (perfil.error || salvo.error) throw perfil.error ?? salvo.error

    // O dono precisa do CEP para editar; o CEP não é legível pela sessão, então
    // ele vem da função própria — e só para o dono. Terceiro recebe `null`.
    const meu = row.owner_user_id === userId
    let endereco: string | null = null
    let enderecoRestrito = false
    if (row.localizacao_publica === "exata") {
      const [leitura, nivel] = await Promise.all([
        client.rpc("read_listing_address", { p_listing_id: id }),
        client.rpc("my_access_level"),
      ])
      if (leitura.error || nivel.error) throw leitura.error ?? nivel.error
      if (![0, 1, 2].includes(nivel.data)) throw new Error("nivel invalido")
      endereco = meu || nivel.data === 2 ? (leitura.data ?? null) : null
      enderecoRestrito = !meu && row.localizacao_publica === "exata" && nivel.data < 2
    }
    let cepDoDono: string | null = null
    if (meu) {
      const local = await client.rpc("get_listing_location", { p_listing_id: id })
      if (local.error) throw local.error
      cepDoDono = local.data[0]?.cep ?? null
    }

    const fotos = [...(row.listing_photos ?? [])].sort((a, b) => a.position - b.position)
    const assinadas = await signPhotoPaths(
      client,
      fotos.map((foto) => foto.path),
    )
    const urls = fotos
      .map((foto) => assinadas.get(foto.path) ?? null)
      .filter((url): url is string => url !== null)

    return responder(
      request,
      {
        anuncio: {
          ...baseDoAnuncio(row),
          ...retiradaEPrazoDoAnuncio(row),
          // O endereço só sai no nível que o anunciante escolheu publicar: a
          // escolha aproximada mostra bairro · cidade (ADR-20261022 §1).
          endereco,
          enderecoRestrito,
          cepDoAnuncio: cepDoDono,
          donoNome: perfil.data?.display_name ?? null,
          donoId: row.owner_user_id,
          fotos: urls,
          // Só o dono edita: ele recebe o id de cada foto e quando o anúncio mudou pela última
          // vez. Foto sem URL vai como nula, para a edição não a perder calada.
          ...(meu
            ? {
                fotosDoDono: fotos.map((foto) => ({
                  id: foto.id,
                  url: assinadas.get(foto.path) ?? null,
                })),
                mexidoEm: row.updated_at,
              }
            : {}),
          meu,
          salvo: salvo.data !== null,
        },
      },
      200,
    )
  } catch (error) {
    log.error("app mercado: detail failed", {
      error: error instanceof Error ? error.message : "unknown",
      userId,
    })
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
