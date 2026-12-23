import { normalizarContatoDeAjuda, PedidoDeAjudaSchema } from "@bivaque/contracts/ajuda"
import { detectCpf } from "@bivaque/domain"
import type { NextRequest, NextResponse } from "next/server"
import { VALOR_DO_CABECALHO_DO_APP } from "../../../../lib/app-api/contrato"
import {
  chaveDeLimite,
  ipConfiavel,
  limitadorConfigurado,
} from "../../../../lib/app-api/entrada-limite"
import { avaliarModoNativo } from "../../../../lib/app-api/modo-nativo"
import {
  clienteDeServicoOuNulo,
  conferirEscrita,
  conferirPorta,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  resolverSessaoOuVisitante,
  responder,
  respostaIndisponivel,
} from "../../../../lib/app-api/rota-do-app"
import {
  CHAVE_DO_LIMITE_GLOBAL,
  LIMITE_DE_AJUDA,
  TAMANHO_PAGINA_AJUDA,
} from "../../../../lib/support/ajuda"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Ajuda pelo app: a pessoa pede ajuda com conta ou sem conta.
//
// - POST com conta: `open_support_ticket` sob o cliente da sessão (RLS); a
//   resposta chega nos avisos do app. Devolve só `{ id }`.
// - POST sem conta: a única credencial é a ausência total de sessão; token ou
//   cookie inválido respondem 401, nunca viram visitante. Exige contato (e-mail
//   ou telefone com DDD) e passa pelo limitador por IP, global e por contato
//   antes de abrir; o limitador que não responde fecha a rota (503). Devolve
//   `{ ok: true }`.
// - GET: só os próprios chamados da sessão, paginados, sem `answered_by`.
//
// Texto e contato nunca entram em log.

const CORPO_MAXIMO = 16 * 1024
const DATA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Cursor opaco: `created_at|id` da última linha, os dois campos da ordenação. */
function lerCursorDepois(valor: string): { criadoEm: string; id: string } | null {
  const partes = valor.split("|")
  if (partes.length !== 2) return null
  const [criadoEm, id] = partes
  if (!criadoEm || !id) return null
  if (!DATA_ISO.test(criadoEm) || Number.isNaN(Date.parse(criadoEm))) return null
  if (!UUID.test(id)) return null
  return { criadoEm, id }
}

function portaDeVisitante(request: NextRequest): NextResponse | null {
  const modo = avaliarModoNativo(request)
  if ("recusa" in modo) return responder(request, { erro: "origem-recusada" }, modo.recusa)
  const porta = conferirPorta(request, modo.nativo ? "bearer" : "cookie")
  if (modo.nativo && request.headers.get("x-bivaque-app") !== VALOR_DO_CABECALHO_DO_APP) {
    return responder(request, { erro: "cabecalho-ausente" }, 403)
  }
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  return null
}

function falhaDaAbertura(request: NextRequest, error: { code?: string }): NextResponse {
  if (error.code === "28000") return responder(request, { erro: "sem-sessao" }, 401)
  if (error.code === "54000") return responder(request, { erro: "limite" }, 429)
  if (error.code === "42501") return responder(request, { erro: "recusado" }, 403)
  if (error.code === "22023" || error.code === "23514")
    return responder(request, { erro: "dados-invalidos" }, 400)
  return respostaIndisponivel(request)
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta

  const brutoDepois = new URL(request.url).searchParams.get("depois")
  const cursor = brutoDepois === null ? null : lerCursorDepois(brutoDepois)
  if (brutoDepois !== null && cursor === null) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }

  try {
    let consulta = auth.sessao.cliente
      .from("support_tickets")
      .select("id, topic, body, status, reply, created_at, answered_at")
      .eq("user_id", auth.sessao.usuario.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(TAMANHO_PAGINA_AJUDA + 1)
    if (cursor !== null) {
      consulta = consulta.or(
        `created_at.lt."${cursor.criadoEm}",and(created_at.eq."${cursor.criadoEm}",id.lt.${cursor.id})`,
      )
    }
    const { data, error } = await consulta
    if (error) return respostaIndisponivel(request)
    const linhas = data ?? []
    const pagina = linhas.slice(0, TAMANHO_PAGINA_AJUDA)
    const ultima = pagina.at(-1)
    const proximo =
      linhas.length > TAMANHO_PAGINA_AJUDA && ultima !== undefined
        ? `${ultima.created_at}|${ultima.id}`
        : null
    return responder(
      request,
      {
        chamados: pagina.map((linha) => ({
          id: linha.id,
          assunto: linha.topic,
          texto: linha.body ?? "",
          situacao: linha.status === "answered" ? "respondido" : "aberto",
          criadoEm: linha.created_at,
          respondidoEm: linha.answered_at,
          resposta: linha.reply,
        })),
        proximo,
      },
      200,
    )
  } catch {
    return respostaIndisponivel(request)
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const sessao = await resolverSessaoOuVisitante(request)
  if (!sessao.ok) return sessao.resposta

  if (sessao.sessao !== null) {
    const porta = conferirEscrita(request, sessao.sessao.via)
    if (porta !== "ok") return responder(request, { erro: porta }, 403)
  } else {
    const recusa = portaDeVisitante(request)
    if (recusa !== null) return recusa
  }

  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const lido = await lerCorpoJson(request, CORPO_MAXIMO)
  if (!lido.ok) {
    return responder(
      request,
      { erro: lido.status === 413 ? "grande-demais" : "dados-invalidos" },
      lido.status,
    )
  }
  const validado = PedidoDeAjudaSchema.safeParse(lido.corpo)
  if (!validado.success) return responder(request, { erro: "dados-invalidos" }, 400)
  const pedido = validado.data

  if (detectCpf(pedido.texto)) {
    return responder(
      request,
      {
        erro: "cpf-no-texto",
        mensagem: "Não escreva CPF no texto do chamado. Conte o que aconteceu sem o número.",
      },
      400,
    )
  }

  if (sessao.sessao !== null) {
    if (pedido.contato !== undefined) {
      return responder(
        request,
        {
          erro: "contato-nao-permitido",
          mensagem: "Com a sua sessão, a resposta chega nos seus avisos. Não é preciso contato.",
        },
        400,
      )
    }
    try {
      const { data, error } = await sessao.sessao.cliente.rpc("open_support_ticket", {
        p_topic: pedido.assunto,
        p_body: pedido.texto,
        p_request_key: pedido.chave,
      })
      if (error) return falhaDaAbertura(request, error)
      if (typeof data !== "string") return respostaIndisponivel(request)
      return responder(request, { id: data }, 201)
    } catch {
      return respostaIndisponivel(request)
    }
  }

  if (pedido.contato === undefined) {
    return responder(
      request,
      {
        erro: "contato-obrigatorio",
        mensagem: "Deixe um e-mail ou um telefone com DDD para respondermos.",
      },
      400,
    )
  }
  if (detectCpf(pedido.contato)) {
    return responder(
      request,
      {
        erro: "contato-invalido",
        mensagem: pedido.contato.includes("@")
          ? "Escreva um e-mail ou um telefone com DDD."
          : "Escreva o telefone com o DDD entre parênteses.",
      },
      400,
    )
  }
  const contato = normalizarContatoDeAjuda(pedido.contato)
  if (contato === null) {
    return responder(
      request,
      { erro: "contato-invalido", mensagem: "Escreva um e-mail ou um telefone com DDD." },
      400,
    )
  }

  if (!limitadorConfigurado()) return respostaIndisponivel(request)
  const servico = clienteDeServicoOuNulo()
  if (servico === null) return respostaIndisponivel(request)

  try {
    const ip = ipConfiavel(request.headers) ?? "sem-ip"
    const { data: liberado, error: erroDoLimite } = await servico.rpc("support_guest_attempt", {
      p_ip_hash: chaveDeLimite("ip", ip),
      p_contact_hash: chaveDeLimite("email", contato.normalizado),
      p_ip_max: LIMITE_DE_AJUDA.ipMax,
      p_contact_max: LIMITE_DE_AJUDA.contatoMax,
      p_window_seconds: LIMITE_DE_AJUDA.janelaSegundos,
      p_global_hash: chaveDeLimite("global", CHAVE_DO_LIMITE_GLOBAL),
      p_global_max: LIMITE_DE_AJUDA.globalMax,
      p_global_window_seconds: LIMITE_DE_AJUDA.globalJanelaSegundos,
    })
    if (erroDoLimite || typeof liberado !== "boolean") return respostaIndisponivel(request)
    if (!liberado) return responder(request, { erro: "limite" }, 429)

    const { data, error } = await servico.rpc("open_anonymous_support_ticket", {
      p_topic: pedido.assunto,
      p_body: pedido.texto,
      p_contact: contato.informado,
      p_request_key: pedido.chave,
    })
    if (error) return falhaDaAbertura(request, error)
    if (typeof data !== "string") return respostaIndisponivel(request)
    return responder(request, { ok: true }, 202)
  } catch {
    return respostaIndisponivel(request)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
