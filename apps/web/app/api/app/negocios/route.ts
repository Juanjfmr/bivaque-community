import {
  abertoAgora,
  fusoDaUf,
  PROVIDER_CATEGORIES,
  PROVIDER_CATEGORY_LABELS,
  type ProviderCategory,
} from "@bivaque/domain"
import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../lib/app-api/rota-do-app"
import { cidadeDaSessao } from "../../../../lib/locality/cidade-da-sessao"
import { log } from "../../../../lib/logger"
import { type Pausa, pausasDosNegocios } from "../../../../lib/providers/app-atendimento"
import {
  contarIndicacoes,
  type NotaDaLista,
  notasDosNegocios,
} from "../../../../lib/providers/app-indicacoes"
import {
  alcanceDaCidade,
  comWhatsApp,
  consultaNegocios,
  dadosDaLista,
  distanciasDosNegocios,
  recorteDoNegocio,
  resumoDoNegocio,
} from "../../../../lib/providers/app-negocios"
import { contarComFotos, fotosDaLista } from "../../../../lib/providers/app-negocios-fotos"
import { validateCategory } from "../../../../lib/providers/showcase"
import { campoDaVila, marcasDaVila } from "../../../../lib/providers/vila"
import { ehUuid } from "../eventos/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Máximo de negócios ocultos que a listagem tira pela URL (os mais recentes). */
const TETO_DE_IDS_OCULTOS = 200

/** A linha da lista em lote mostra o trabalho com três fotos. */
const FOTOS_POR_LINHA = 3

/** Máximo de favoritos que `salvos=1` leva à consulta (os guardados por último). */
const TETO_DE_SALVOS = 200

function lerCursor(valor: string): string | null {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(valor)) return null
  const id = Buffer.from(valor, "base64url").toString("utf8")
  return ehUuid(id) && Buffer.from(id).toString("base64url") === valor ? id : null
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const busca = new URL(request.url).searchParams
  const lote = busca.get("lote") === "1"
  const soSalvos = busca.get("salvos") === "1"
  const limite = lote ? 100 : 20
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
    if (soSalvos) {
      const guardados = await client
        .from("provider_favorites")
        .select("provider_id")
        .eq("user_id", auth.sessao.usuario.id)
        .order("created_at", { ascending: false })
        .limit(TETO_DE_SALVOS)
      if (guardados.error) throw guardados.error
      query = query.in(
        "id",
        (guardados.data ?? []).map((f) => f.provider_id),
      )
    }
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
    if (cursor !== null) query = query.gt("id", cursor)
    const { data, error } = await query.order("id", { ascending: true }).limit(limite + 1)
    if (error) throw error
    const pagina = (data ?? []).slice(0, limite)
    const ids = pagina.map((n) => n.id)
    const salvos = new Set<string>()
    if (soSalvos) for (const n of pagina) salvos.add(n.id)
    else if (lote && pagina.length) {
      const favoritos = await client
        .from("provider_favorites")
        .select("provider_id")
        .eq("user_id", auth.sessao.usuario.id)
        .in("provider_id", ids)
      if (favoritos.error) throw favoritos.error
      for (const f of favoritos.data ?? []) salvos.add(f.provider_id)
    }
    const [indicacoes, dados, marcas] = await Promise.all([
      contarIndicacoes(client, ids),
      dadosDaLista(client, ids),
      marcasDaVila(client, ids),
    ])
    // Foto é enfeite da lista: se falhar, os negócios aparecem sem ela.
    let fotos: ReadonlyMap<string, readonly string[]> = new Map()
    let comFotos = 0
    try {
      ;[fotos, comFotos] = await Promise.all([
        fotosDaLista(client, ids, lote ? FOTOS_POR_LINHA : 1),
        soSalvos ? 0 : contarComFotos(client, { alcance, ocultos: idsOcultos, categoria }),
      ])
    } catch {
      log.error("app_negocios_photos_failed")
    }
    // O aviso de pausa também é apoio: sem ele, a página do negócio ainda informa.
    let pausas: ReadonlyMap<string, Pausa> = new Map()
    try {
      pausas = await pausasDosNegocios(client, ids)
    } catch {
      log.error("app_negocios_pauses_failed")
    }
    // A frase de quem indicou também é apoio.
    let notas: ReadonlyMap<string, NotaDaLista> = new Map()
    try {
      notas = await notasDosNegocios(client, ids)
    } catch {
      log.error("app_negocios_notes_failed")
    }
    // Sem saber do contato, a linha fica sem o botão Chamar; a página do negócio ainda o tem.
    let comContato: ReadonlySet<string> = new Set()
    try {
      comContato = await comWhatsApp(client, ids)
    } catch {
      log.error("app_negocios_contacts_failed")
    }
    // A distância só serve à ordem "Mais perto": sem ela a lista segue sem essa opção.
    let distancias: ReadonlyMap<string, number> = new Map()
    try {
      const pessoa = { userId: auth.sessao.usuario.id, cidadeId: cidade.id }
      distancias = await distanciasDosNegocios(client, pessoa, dados)
    } catch {
      log.error("app_negocios_distances_failed")
    }
    const agora = new Date()
    const fuso = fusoDaUf(cidade.uf)
    const negocios = pagina.map((n) => {
      // Sem horário informado não há resposta; em pausa, o horário não vale.
      const semana = dados.get(n.id)?.semana
      const aberto = semana ? !pausas.has(n.id) && abertoAgora(semana, agora, fuso) : null
      const resumo = resumoDoNegocio(n, indicacoes.get(n.id) ?? 0)
      return {
        ...resumo,
        ...recorteDoNegocio(resumo, dados.get(n.id)),
        ...campoDaVila(marcas, n.id),
        ...(aberto === null ? {} : { abertoAgora: aberto }),
        ...(distancias.has(n.id) ? { distanciaKm: distancias.get(n.id) } : {}),
        foto: fotos.get(n.id)?.[0] ?? null,
        ...(lote ? { fotos: fotos.get(n.id) ?? [] } : {}),
        temWhatsApp: comContato.has(n.id),
        pausa: pausas.get(n.id) ?? null,
        nota: notas.get(n.id) ?? null,
        ...(lote || soSalvos ? { salvo: salvos.has(n.id) } : {}),
      }
    })
    const ultimo = pagina.at(-1)
    return responder(
      request,
      {
        negocios,
        comFotos,
        categorias: PROVIDER_CATEGORIES.map((id) => ({ id, nome: PROVIDER_CATEGORY_LABELS[id] })),
        cidade: cidade.nome,
        proximo:
          (data?.length ?? 0) > limite && ultimo
            ? Buffer.from(ultimo.id, "utf8").toString("base64url")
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
