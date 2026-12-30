import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../../lib/app-api/rota-do-app"
import { filtroPrazoTerminou } from "../../../../../lib/listings/prazo"
import { signPhotoPaths } from "../../../../../lib/listings/queries"
import {
  type AnuncioBruto,
  baseDoAnuncio,
  ehUuid,
  retiradaEPrazoDoAnuncio,
  SELECT_ANUNCIO,
} from "../_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const parametros = new URL(request.url).searchParams
  const depois = parametros.get("depois")
  // `vencidos=1`: os desapegos cujo prazo terminou e que esperam o "Já vendeu?".
  const vencidos = parametros.get("vencidos")
  if (vencidos !== null && vencidos !== "1")
    return responder(request, { erro: "corpo-invalido" }, 400)
  if (depois !== null && !ehUuid(depois))
    return responder(request, { erro: "cursor-invalido" }, 400)
  try {
    const client = auth.sessao.cliente
    let query = client
      .from("listings")
      .select(SELECT_ANUNCIO)
      .eq("owner_user_id", auth.sessao.usuario.id)
      .order("id", { ascending: false })
      .limit(20)
    if (depois !== null) query = query.lt("id", depois)
    if (vencidos !== null) {
      query = query.eq("kind", "item").eq("status", "active").or(filtroPrazoTerminou())
    }
    const result = await query
    if (result.error) throw result.error
    const rows = (result.data ?? []) as unknown as AnuncioBruto[]
    // O CEP não é legível pela sessão (grant por coluna): o dono recebe o dele
    // pela função própria, para o formulário de edição poder mostrá-lo.
    const locais = await client.rpc("get_listing_location")
    if (locais.error) throw locais.error
    const cepPorId = new Map(
      (locais.data ?? []).map((linha) => [linha.listing_id, linha.cep] as const),
    )
    const capas = rows.map(
      (row) => [...(row.listing_photos ?? [])].sort((a, b) => a.position - b.position)[0]?.path,
    )
    const assinadas = await signPhotoPaths(
      client,
      capas.filter((path): path is string => path !== undefined),
    )
    if (capas.some((path) => path !== undefined && !assinadas.has(path)))
      throw new Error("unsigned photo")
    return responder(
      request,
      {
        anuncios: rows.map((row, index) => ({
          ...baseDoAnuncio(row),
          ...retiradaEPrazoDoAnuncio(row),
          mexidoEm: row.updated_at,
          foto: assinadas.get(capas[index] ?? "") ?? null,
          // Só o dono chega aqui: o CEP é para ele, nunca para terceiro.
          cep: cepPorId.get(row.id) ?? null,
        })),
        proximo: rows.length === 20 ? (rows.at(-1)?.id ?? null) : null,
        cidade: null,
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
