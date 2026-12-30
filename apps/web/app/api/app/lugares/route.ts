import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../lib/app-api/rota-do-app"
import { cidadeDaSessao } from "../../../../lib/locality/cidade-da-sessao"
import { log } from "../../../../lib/logger"
import { bairroDaPessoa, listarLocais } from "../../../../lib/search/locais"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const PASSO = 30
const PAGINA_MAXIMA = 200
const AREAS = { saude: "health", escolas: "school" } as const

/** Saúde e escolas da cidade da sessão, com filtros. Só para quem tem conta. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const busca = new URL(request.url).searchParams
  const ler = (chave: string) => (busca.get(chave) ?? "").trim()
  const termo = ler("q")
  const area = ler("area")
  const faz = ler("faz")
  const bairro = ler("bairro")
  const pagina = Number(ler("pagina") || "1")
  if (
    termo.length > 100 ||
    faz.length > 80 ||
    bairro.length > 80 ||
    (area !== "" && !Object.hasOwn(AREAS, area)) ||
    !Number.isInteger(pagina) ||
    pagina < 1 ||
    pagina > PAGINA_MAXIMA
  ) {
    return responder(request, { erro: "parametro-invalido" }, 400)
  }
  try {
    const client = auth.sessao.cliente
    const userId = auth.sessao.usuario.id
    const [cidade, perto] = await Promise.all([
      cidadeDaSessao(client, userId),
      bairroDaPessoa(client, userId),
    ])
    if (cidade === null) return responder(request, { erro: "sem-cidade" }, 403)
    const lista = await listarLocais(client, {
      cidadeId: cidade.id,
      termo,
      area: area === "" ? null : AREAS[area as keyof typeof AREAS],
      faz,
      bairro,
      soPublica: busca.get("publica") === "1",
      perto,
      limite: PASSO,
      pulo: (pagina - 1) * PASSO,
    })
    return responder(
      request,
      {
        cidade: cidade.nome,
        bairro: perto,
        total: lista.total,
        so_escolas: lista.soEscolas,
        locais: lista.itens,
        especialidades: lista.especialidades,
        bairros: lista.bairros,
        proximo: pagina * PASSO < lista.total && pagina < PAGINA_MAXIMA ? pagina + 1 : null,
      },
      200,
    )
  } catch {
    log.error("app_local_services_list_failed")
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
