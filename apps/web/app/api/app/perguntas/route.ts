import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
} from "../../../../lib/app-api/rota-do-app"
import {
  INDICATION_CATEGORIES,
  type IndicationCategory,
} from "../../../../lib/indications/indications"
import { cidadeDaSessao } from "../../../../lib/locality/cidade-da-sessao"
import { log } from "../../../../lib/logger"
import { lerNovaPergunta } from "../../../../lib/recommendations/create"
import { interpretarErroDoBanco } from "../eventos/_comum"
import {
  apresentarPergunta,
  contarQuemSegue,
  destaquesDasPerguntas,
  nomesDeAutores,
} from "./_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const LIMITE_PADRAO = 20
const LIMITE_MAXIMO = 50

/** O tópico escolhido ao perguntar é também o filtro da lista (item fechado do enum). */
const TOPICOS = new Set<string>(INDICATION_CATEGORIES.map((item) => item.id))

/**
 * Os filtros da tela viram os argumentos de `list_indications`, no servidor:
 * "Todas" é a cidade inteira, "Para ajudar" é pergunta aberta de outra pessoa, "Resolvidas" é resolvida, e
 * "Minhas" é a autoria de quem lê. `null` é "não filtra".
 */
const FILTROS = {
  todas: { p_resolved: null, p_mine: null },
  ajuda: { p_resolved: false, p_mine: false },
  resolvidas: { p_resolved: true, p_mine: null },
  minhas: { p_resolved: null, p_mine: true },
} as const

type NomeDoFiltro = keyof typeof FILTROS
const FILTRO_PADRAO: NomeDoFiltro = "ajuda"

function ehFiltro(valor: string): valor is NomeDoFiltro {
  return Object.hasOwn(FILTROS, valor)
}

/**
 * A memória de perguntas da cidade da sessão (F04), pela mesma porta da web
 * antiga: `list_indications` (migration 20260926004501, reescrita em
 * 20261022130513 e 20261024110000). Ela já exclui o que QUEM LÊ ocultou e
 * ordena no servidor — a tela não reordena nem filtra por conta própria.
 *
 * A paginação é por deslocamento, porque é o que a função aceita: `depois` é a
 * posição da próxima página, opaca para quem chama (a tela só devolve o que
 * recebeu). Página cheia sugere que há mais; página curta é o fim.
 *
 * Falha de leitura do banco é 503, nunca lista vazia: um banco fora
 * renderizado como "ninguém perguntou nada" esconde o erro no meio da tela.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const url = new URL(request.url)

  const brutoFiltro = url.searchParams.get("filtro")
  const filtro = brutoFiltro === null ? FILTRO_PADRAO : brutoFiltro
  const brutoDepois = url.searchParams.get("depois")
  const depois = brutoDepois === null ? 0 : Number(brutoDepois)
  const brutoLimite = url.searchParams.get("limite")
  const limite = brutoLimite === null ? LIMITE_PADRAO : Number(brutoLimite)
  const brutoTopico = url.searchParams.get("topico")
  const topico = brutoTopico === null || brutoTopico === "" ? null : brutoTopico
  if (
    !ehFiltro(filtro) ||
    (topico !== null && !TOPICOS.has(topico)) ||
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
    const cidade = await cidadeDaSessao(client, userId)
    if (cidade === null) {
      return responder(request, { perguntas: [], proximo: null, cidade: "", resolvidas: 0 }, 200)
    }

    const regra = FILTROS[filtro]
    // O número do cabeçalho ("indicações resolvidas") não sai da página: a
    // função de lista não devolve total. A contagem é da cidade que a sessão
    // alcança, sob RLS, e só é pedida na primeira página. Ela usa a MESMA régua
    // da lista — pergunta de origem dupla entra, e o que quem lê ocultou sai —
    // por `count_indications` (RUN-178); antes, um atalho na tabela ignorava as
    // duas coisas.
    const contagem =
      depois === 0
        ? await client.rpc("count_indications", { p_locality_id: cidade.id })
        : { data: null, error: null }
    if (contagem.error) throw contagem.error

    const { data, error } = await client.rpc("list_indications", {
      p_locality_id: cidade.id,
      p_limit: limite,
      p_offset: depois,
      ...(regra.p_resolved === null ? {} : { p_resolved: regra.p_resolved }),
      ...(regra.p_mine === null ? {} : { p_mine: regra.p_mine }),
      // Tópico é filtro de lista, não de cidade: a RPC já conhece p_category.
      ...(topico === null ? {} : { p_category: topico as IndicationCategory }),
    })
    if (error) throw error

    const linhas = data ?? []
    // A função de lista não devolve a autoria (de propósito: ela é da memória,
    // não de um perfil). A tela precisa dela para dizer "Você" e para não
    // anunciar o nome de outra pessoa no lugar errado — então a página é lida
    // pela mesma sessão, sob RLS, e os nomes vêm de `profiles`.
    const ids = linhas.map((linha) => linha.id)
    const autores = new Map<string, string>()
    if (ids.length > 0) {
      const pedidos = await client
        .from("recommendation_requests")
        .select("id,author_id")
        .in("id", ids)
      if (pedidos.error) throw pedidos.error
      for (const pedido of pedidos.data ?? []) autores.set(pedido.id, pedido.author_id)
    }
    // Só a pergunta sem resposta mostra quantas famílias querem saber.
    const semResposta = linhas.filter((linha) => linha.reply_count === 0).map((linha) => linha.id)
    const comResposta = linhas.filter((linha) => linha.reply_count > 0).map((linha) => linha.id)
    const [nomes, seguem, destaques] = await Promise.all([
      nomesDeAutores(client, [...autores.values()]),
      contarQuemSegue(client, semResposta),
      destaquesDasPerguntas(client, comResposta),
    ])

    const perguntas = linhas.map((linha) => ({
      ...apresentarPergunta(
        {
          id: linha.id,
          title: linha.title,
          category: linha.category,
          created_at: linha.created_at,
          is_resolved: linha.is_resolved === true,
          reply_count: linha.reply_count,
          author_id: autores.get(linha.id) ?? "",
          group_id: linha.group_id,
          group_name: linha.group_name,
        },
        nomes,
        userId,
        seguem.get(linha.id) ?? 0,
      ),
      destaque: destaques.get(linha.id) ?? null,
    }))
    return responder(
      request,
      {
        perguntas,
        proximo: linhas.length === limite ? String(depois + limite) : null,
        cidade: cidade.nome,
        resolvidas: contagem.data ?? 0,
      },
      200,
    )
  } catch (error) {
    log.error("app perguntas: read failed", {
      error: error instanceof Error ? error.message : "unknown",
      userId,
    })
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return responder(request, { erro: "corpo-invalido" }, 400)
  }
  const lido = await lerCorpoJson(request)
  const pergunta = lido.ok ? lerNovaPergunta(lido.corpo) : null
  if (!pergunta) return responder(request, { erro: "dados-invalidos" }, 400)
  try {
    const client = auth.sessao.cliente
    const userId = auth.sessao.usuario.id
    const cidade = await cidadeDaSessao(client, userId)
    if (!cidade) return responder(request, { erro: "sem-cidade" }, 403)
    const result = await client
      .from("recommendation_requests")
      .insert({
        ...pergunta,
        author_id: userId,
        locality_id: cidade.id,
      })
      .select("id")
      .single()
    if (result.error) {
      const falha = interpretarErroDoBanco(result.error.code, {
        recusado: "Sua conta não pode perguntar nesta cidade.",
        dados: "Revise os dados da pergunta.",
      })
      return responder(request, falha.corpo, falha.status)
    }
    if (!result.data) throw new Error("insert without result")
    return responder(request, { pergunta: { id: result.data.id } }, 201)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
