import {
  PROVIDER_CATEGORIES,
  PROVIDER_CATEGORY_LABELS,
  type ProviderCategory,
} from "@bivaque/domain"
import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../lib/app-api/rota-do-app"
import { cidadeDaSessao } from "../../../../lib/locality/cidade-da-sessao"
import { log } from "../../../../lib/logger"
import {
  alcanceDaCidade,
  consultaNegocios,
  resumoDoNegocio,
} from "../../../../lib/providers/app-negocios"
import { validateCategory } from "../../../../lib/providers/showcase"
import { ehUuid } from "../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Máximo de negócios ocultos que a listagem tira pela URL (os mais recentes). */
const TETO_DE_IDS_OCULTOS = 200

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
    // V1-005: o negócio com relato aberto de `seguranca` fica fora da listagem até a decisão do
    // operador. A leitura falha fechada: um erro aqui é 503, nunca a lista sem o filtro.
    const ocultos = await client.rpc("hidden_provider_ids")
    if (ocultos.error) throw ocultos.error
    // O banco devolve do relato mais recente ao mais antigo. Os ids vão na URL, então há um teto
    // defensivo: acima dele, só os mais recentes entram e a métrica (sem dado pessoal) avisa.
    // Acompanhamento: o filtro deve ir para o banco (consulta sem lista de ids na URL).
    const todosOcultos = (ocultos.data ?? []).filter(ehUuid)
    if (todosOcultos.length > TETO_DE_IDS_OCULTOS) {
      log.warn("app negocios: hidden ids capped", {
        total: todosOcultos.length,
        cap: TETO_DE_IDS_OCULTOS,
      })
    }
    const idsOcultos = todosOcultos.slice(0, TETO_DE_IDS_OCULTOS)
    if (idsOcultos.length > 0) query = query.not("id", "in", `(${idsOcultos.join(",")})`)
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
