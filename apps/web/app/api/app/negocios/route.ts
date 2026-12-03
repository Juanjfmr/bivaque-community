import {
  PROVIDER_CATEGORIES,
  PROVIDER_CATEGORY_LABELS,
  type ProviderCategory,
} from "@bivaque/domain"
import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../lib/app-api/rota-do-app"
import { cidadeDaSessao } from "../../../../lib/locality/cidade-da-sessao"
import {
  alcanceDaCidade,
  consultaNegocios,
  resumoDoNegocio,
} from "../../../../lib/providers/app-negocios"
import { validateCategory } from "../../../../lib/providers/showcase"
import { ehUuid } from "../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function lerCursor(valor: string): { indicacoes: number; id: string } | null {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(valor)) return null
  try {
    const texto = Buffer.from(valor, "base64url").toString("utf8")
    if (Buffer.from(texto, "utf8").toString("base64url") !== valor) return null
    const match = /^(0|[1-9][0-9]{0,9})\.([0-9a-f-]+)$/i.exec(texto)
    if (!match?.[1] || !match[2] || !ehUuid(match[2])) return null
    const indicacoes = Number(match[1])
    return indicacoes <= 2147483647 ? { indicacoes, id: match[2] } : null
  } catch {
    return null
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const busca = new URL(request.url).searchParams
  const categoria = busca.get("categoria")
  const depois = busca.get("depois")
  const cursor = depois === null ? null : lerCursor(depois)
  if (
    (categoria !== null && !validateCategory(categoria).ok) ||
    (depois !== null && cursor === null)
  ) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  try {
    const client = auth.sessao.cliente
    const cidade = await cidadeDaSessao(client, auth.sessao.usuario.id)
    if (cidade === null) return responder(request, { erro: "sem-cidade" }, 403)
    const alcance = await alcanceDaCidade(client, cidade.id)
    let query = consultaNegocios(client, alcance)
    if (categoria !== null) query = query.eq("category", categoria as ProviderCategory)
    if (cursor !== null) {
      query = query.or(
        `seed_referrals_count.lt.${cursor.indicacoes},and(seed_referrals_count.eq.${cursor.indicacoes},id.gt.${cursor.id})`,
      )
    }
    const { data, error } = await query
      .order("seed_referrals_count", { ascending: false })
      .order("id", { ascending: true })
      .limit(21)
    if (error) throw error
    const pagina = (data ?? []).slice(0, 20)
    const negocios = pagina.map(resumoDoNegocio)
    const ultimo = pagina.at(-1)
    return responder(
      request,
      {
        negocios,
        categorias: PROVIDER_CATEGORIES.map((id) => ({ id, nome: PROVIDER_CATEGORY_LABELS[id] })),
        cidade: cidade.nome,
        proximo:
          (data?.length ?? 0) > 20 && ultimo
            ? Buffer.from(`${ultimo.seed_referrals_count}.${ultimo.id}`, "utf8").toString(
                "base64url",
              )
            : null,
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
