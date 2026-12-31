import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../lib/app-api/rota-do-app"
import { log } from "../../../../lib/logger"
import { lerAlvosDosLembretes } from "../../../../lib/notifications/alvos-dos-lembretes"
import {
  alvosVisiveisDasDenuncias,
  type DenunciaLida,
} from "../../../../lib/notifications/alvos-visiveis"
import {
  type AvisoDoBanco,
  avisoMostraAtor,
  destinoDoAviso,
  rotuloDoAvisoComAtor,
} from "../../../../lib/notifications/destino-do-app"
import {
  detalheDoAchado,
  detalheDoLembrete,
  fraseDoLembrete,
} from "../../../../lib/notifications/lembretes"
import { bairroDaPessoa } from "../../../../lib/search/locais"
import { nomesDeAutores } from "../perguntas/_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Avisos do próprio Bivaque que citam um negócio ou um anúncio. */
const TIPOS_COM_ALVO_LIDO: ReadonlySet<string> = new Set(["reminder", "wanted_item"])

const LIMITE_PADRAO = 20
const LIMITE_MAXIMO = 50

/** A linha agrupada como o app a recebe. */
type LinhaDeAviso = {
  id: string
  tipo: string
  texto: string
  /** O título da pergunta ou o detalhe do lembrete; `null` quando não há o que dizer. */
  assunto: string | null
  destino: string
  lida: boolean
  criadaEm: string
  grupo: string
  total: number
}

/**
 * Os avisos do próprio membro (F09), pela caixa que a web antiga usa
 * (`public.notifications`, RLS por destinatário).
 *
 * A pessoa vem da sessão: `recipient_user_id` nunca é lido da query nem do
 * corpo. A cidade não entra — aviso é pessoal.
 *
 * A contagem de não lidos é sempre do destinatário inteiro, e não da página:
 * o contador da casca não pode divergir da lista quando ela passa de uma
 * página. Falha de leitura é 503, nunca lista vazia.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const url = new URL(request.url)

  const brutoFiltro = url.searchParams.get("filtro")
  const filtro = brutoFiltro ?? "todas"
  const brutoDepois = url.searchParams.get("depois")
  const depois = brutoDepois === null ? 0 : Number(brutoDepois)
  const brutoLimite = url.searchParams.get("limite")
  const limite = brutoLimite === null ? LIMITE_PADRAO : Number(brutoLimite)
  if (
    (filtro !== "todas" && filtro !== "nao-lidas") ||
    !Number.isInteger(depois) ||
    depois < 0 ||
    !Number.isInteger(limite) ||
    limite < 1 ||
    limite > LIMITE_MAXIMO
  ) {
    return responder(request, { erro: "corpo-invalido" }, 400)
  }

  const userId = auth.sessao.usuario.id
  try {
    const client = auth.sessao.cliente
    const bloqueios = await client
      .from("dm_blocks")
      .select("blocker_user_id,blocked_user_id")
      .or(`blocker_user_id.eq.${userId},blocked_user_id.eq.${userId}`)
    if (bloqueios.error) throw bloqueios.error
    const bloqueados = [
      ...new Set(
        (bloqueios.data ?? []).map((b) =>
          b.blocker_user_id === userId ? b.blocked_user_id : b.blocker_user_id,
        ),
      ),
    ]
    const filtroDeAtores = `actor_user_id.is.null,actor_user_id.not.in.(${bloqueados.join(",")})`
    let consulta = client
      .from("notifications")
      .select("id,type,action,target_type,target_id,actor_user_id,read_at,created_at")
      .eq("recipient_user_id", userId)
      .order("created_at", { ascending: false })
      .range(depois, depois + limite - 1)
    if (bloqueados.length > 0) consulta = consulta.or(filtroDeAtores)
    if (filtro === "nao-lidas") consulta = consulta.is("read_at", null)
    let consultaContagem = client
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_user_id", userId)
      .is("read_at", null)
    if (bloqueados.length > 0) consultaContagem = consultaContagem.or(filtroDeAtores)

    const [pagina, contagem, quieto] = await Promise.all([
      consulta,
      consultaContagem,
      client.rpc("my_quiet_hours_now"),
    ])
    if (pagina.error) throw pagina.error
    if (contagem.error) throw contagem.error
    // Só decide se o sino mostra o ponto: sem resposta, a caixa segue sem silêncio.
    if (quieto.error) {
      log.error("app avisos: quiet hours unreadable", {
        error: quieto.error.message ?? "unknown",
        userId,
      })
    }

    // Avisos agrupados (ADR-20261107 item 3): mesmo tipo, ação e alvo viram uma
    // linha só — a mais recente, com a contagem. A chave do grupo viaja opaca na
    // resposta: quem marca lido devolve a chave e o servidor marca o grupo todo.
    // shortcut: o agrupamento é dentro da página lida; um grupo que cruza a
    // borda da página aparece uma vez em cada página com a contagem parcial.
    const linhas = pagina.data ?? []

    // Denúncia analisada aponta para a linha do report, que não é tela no app.
    // A linha vem pelo cliente da sessão (RLS reporter-only): nada alcança
    // denúncia alheia nem revela quem denunciou. O alvo só entra no destino se
    // a tela que o abre ainda o lê (alvosVisiveisDasDenuncias); apagado, sem
    // leitura ou com falha, o destino é a tela segura, e a caixa não para.
    const idsDeDenuncia = [
      ...new Set(
        linhas.filter((linha) => linha.type === "report_resolved").map((linha) => linha.target_id),
      ),
    ]
    let denuncias: readonly DenunciaLida[] = []
    if (idsDeDenuncia.length > 0) {
      const lidas = await client
        .from("reports")
        .select("id,target_type,target_id")
        .in("id", idsDeDenuncia)
      if (lidas.error) {
        log.error("app avisos: report targets unreadable", {
          error: lidas.error.message ?? "unknown",
          userId,
        })
      }
      denuncias = lidas.data ?? []
    }
    const alvosDaDenuncia = await alvosVisiveisDasDenuncias(client, denuncias)

    const avisosDoBanco: AvisoDoBanco[] = linhas.map((linha) => ({
      id: linha.id,
      tipo: linha.type,
      acao: linha.action,
      alvoTipo: linha.target_type,
      alvoId: linha.target_id,
      atorId: linha.actor_user_id,
      lida: linha.read_at !== null,
      criadaEm: linha.created_at,
    }))
    // Só o nome público (`profiles.display_name`, o mesmo das conversas), pelos
    // ids dos atores que podem aparecer, em uma leitura pela RLS da sessão.
    // Falha de leitura vira "Alguém" e a caixa continua respondendo 200.
    const idsDosAtores = [
      ...new Set(
        avisosDoBanco
          .filter((aviso) => aviso.atorId !== null && avisoMostraAtor(aviso))
          .map((aviso) => aviso.atorId as string),
      ),
    ]
    let nomesDosAtores: ReadonlyMap<string, string> = new Map()
    if (idsDosAtores.length > 0) {
      try {
        nomesDosAtores = await nomesDeAutores(client, idsDosAtores)
      } catch (falha) {
        log.error("app avisos: actor names unreadable", {
          error: falha instanceof Error ? falha.message : "unknown",
          userId,
        })
      }
    }

    // O título da pergunta diz do que o aviso fala. Vem pela RLS da sessão: apagada,
    // fora do alcance ou com falha de leitura, o aviso fica só com a frase.
    const idsDasPerguntas = [
      ...new Set(
        avisosDoBanco
          .filter(
            (aviso) =>
              aviso.alvoTipo === "recommendation_request" &&
              (aviso.tipo === "recommendation_reply" ||
                (aviso.tipo === "recommendation_request" && aviso.acao !== "digest")),
          )
          .map((aviso) => aviso.alvoId),
      ),
    ]
    const titulos = new Map<string, string>()
    if (idsDasPerguntas.length > 0) {
      const lidas = await client
        .from("recommendation_requests")
        .select("id,title")
        .in("id", idsDasPerguntas)
        .eq("is_deleted", false)
      if (lidas.error) {
        log.error("app avisos: question titles unreadable", {
          error: lidas.error.message ?? "unknown",
          userId,
        })
      }
      for (const pergunta of lidas.data ?? []) titulos.set(pergunta.id, pergunta.title)
    }

    // Lembrete e "o que você procura": o nome do negócio e o título do anúncio, pela sessão. O que
    // ela não lê (ou falhar) fica com a frase sem nome.
    const alvosDoLembrete = (alvoTipo: string) => [
      ...new Set(
        avisosDoBanco
          .filter((aviso) => TIPOS_COM_ALVO_LIDO.has(aviso.tipo) && aviso.alvoTipo === alvoTipo)
          .map((aviso) => aviso.alvoId),
      ),
    ]
    const [alvos, meuBairro] = await Promise.all([
      lerAlvosDosLembretes(client, {
        negocios: alvosDoLembrete("provider"),
        anuncios: alvosDoLembrete("listing"),
      }),
      // Só decide se o bairro do anúncio aparece quando ele é vila; sem leitura, fica de fora.
      avisosDoBanco.some((aviso) => aviso.tipo === "wanted_item")
        ? bairroDaPessoa(client, userId)
        : null,
    ])

    const grupos = new Map<string, LinhaDeAviso>()
    for (const aviso of avisosDoBanco) {
      const chave = `${aviso.tipo}|${aviso.acao}|${aviso.alvoTipo}|${aviso.alvoId}`
      const existente = grupos.get(chave)
      if (existente === undefined) {
        grupos.set(chave, {
          id: aviso.id,
          tipo: aviso.tipo,
          texto:
            aviso.tipo === "reminder"
              ? fraseDoLembrete(aviso, alvos)
              : rotuloDoAvisoComAtor(
                  aviso,
                  aviso.atorId === null ? null : (nomesDosAtores.get(aviso.atorId) ?? null),
                ),
          assunto:
            aviso.tipo === "reminder"
              ? detalheDoLembrete(aviso, alvos)
              : aviso.tipo === "wanted_item"
                ? detalheDoAchado(alvos.anuncios.get(aviso.alvoId), meuBairro)
                : aviso.acao === "digest"
                  ? null
                  : (titulos.get(aviso.alvoId) ?? null),
          destino: destinoDoAviso(aviso, alvosDaDenuncia.get(aviso.alvoId) ?? null),
          lida: aviso.lida,
          criadaEm: aviso.criadaEm,
          grupo: chave,
          total: 1,
        })
      } else {
        existente.total += 1
        if (!aviso.lida) existente.lida = false
      }
    }
    const avisos = [...grupos.values()]

    return responder(
      request,
      {
        avisos,
        proximo: linhas.length === limite ? String(depois + limite) : null,
        naoLidos: contagem.count ?? 0,
        silencio: quieto.data === true,
      },
      200,
    )
  } catch (error) {
    log.error("app avisos: read failed", {
      error: error instanceof Error ? error.message : "unknown",
      userId,
    })
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
