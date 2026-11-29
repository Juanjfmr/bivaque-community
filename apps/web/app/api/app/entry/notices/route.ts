import type { NextRequest, NextResponse } from "next/server"
import {
  clienteDeServicoOuNulo,
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  opcoesDoApp,
  responder,
  respostaIndisponivel,
} from "../../../../../lib/app-api/rota-do-app"
import { log } from "../../../../../lib/logger"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Etapa "avisos" da entrada pelo app (LAN-F01, ADR-20261101 §3).
//
// A escolha é só uma: ativar os quatro tipos que a tabela canônica
// (`notification_preferences`) conhece, ou deixar para depois. O corpo é o
// enum, nunca colunas soltas: o dono da linha vem SEMPRE da sessão resolvida no
// servidor, e e-mail, telefone, push token e as demais colunas não passam por
// aqui — a preferência de e-mail tem o caminho dela.
//
// A gravação usa o cliente de serviço com autorização explícita no código, como
// o rascunho da entrada: a rota decide os quatro booleanos de uma vez, para a
// etapa não deixar a preferência pela metade.

const CORPO_MAXIMO = 4 * 1024

const AVISOS = ["ativados", "agora-nao"] as const
type Avisos = (typeof AVISOS)[number]

function ehAvisos(valor: unknown): valor is Avisos {
  return valor === "ativados" || valor === "agora-nao"
}

/**
 * Apaga o rascunho do dono da sessão. É a única limpeza da tabela: o POST
 * legado e o DELETE de encerramento (ENTRA-001) usam a mesma porta, com o id
 * vindo sempre da sessão resolvida, nunca do corpo. `null` significa sucesso —
 * apagar uma linha que já não existe é idempotente.
 */
async function apagarRascunho(
  request: NextRequest,
  userId: string,
  cabecalhos: Readonly<Record<string, string>>,
): Promise<NextResponse | null> {
  const servico = clienteDeServicoOuNulo()
  if (servico === null) return respostaIndisponivel(request)
  const { error } = await servico.from("entry_progress").delete().eq("user_id", userId)
  if (error) {
    log.error("entry notices: draft cleanup failed", {
      error: error.message,
      userId,
    })
    return responder(request, { erro: "gravacao-indisponivel" }, 503, cabecalhos)
  }
  return null
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const sessao = await exigirSessao(request)
  if (!sessao.ok) return sessao.resposta

  const porta = conferirEscrita(request, sessao.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403, sessao.sessao.cabecalhos)

  const lido = await lerCorpoJson(request, CORPO_MAXIMO)
  if (!lido.ok) {
    const erro = lido.status === 413 ? "grande-demais" : "corpo-invalido"
    return responder(request, { erro }, lido.status, sessao.sessao.cabecalhos)
  }

  const avisos = lido.corpo["avisos"]
  if (!ehAvisos(avisos)) {
    return responder(request, { erro: "avisos-invalidos" }, 400, sessao.sessao.cabecalhos)
  }

  // "ativados" liga os quatro tipos; "agora-nao" desliga os quatro. Nada de
  // mesclar com o estado anterior: a etapa vale por inteiro. A gravação usa o
  // cliente da sessão: a RLS da tabela já deixa o dono ler, inserir e atualizar
  // a própria linha.
  const ativados = avisos === "ativados"
  const userId = sessao.sessao.usuario.id
  const { error } = await sessao.sessao.cliente.from("notification_preferences").upsert(
    {
      user_id: userId,
      messages: ativados,
      comments: ativados,
      events: ativados,
      mentions: ativados,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  )

  if (error) {
    log.error("entry notices: notification preferences write failed", {
      error: error.message,
      userId,
    })
    return responder(request, { erro: "gravacao-indisponivel" }, 503, sessao.sessao.cabecalhos)
  }

  // O aviso é a última etapa do caminho legado: a entrada termina aqui e o
  // rascunho não fica para trás.
  const limpeza = await apagarRascunho(request, userId, sessao.sessao.cabecalhos)
  if (limpeza !== null) return limpeza

  return responder(request, { ok: true, avisos }, 200, sessao.sessao.cabecalhos)
}

/**
 * ENTRA-001: encerramento da entrada pelo app (Entrar, Pular e fim do convite).
 *
 * Não é a etapa de avisos: não grava preferência nenhuma. Apenas apaga o
 * rascunho da própria sessão, pela mesma limpeza do POST legado. Sem sessão
 * responde 401; a escrita por cookie exige o cabeçalho do app e a origem
 * permitida; o dono da linha vem da sessão, nunca do pedido. Falha na limpeza
 * é 503, para a tela poder oferecer "Tentar de novo" sem fingir sucesso.
 */
export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const sessao = await exigirSessao(request)
  if (!sessao.ok) return sessao.resposta

  const porta = conferirEscrita(request, sessao.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403, sessao.sessao.cabecalhos)

  const limpeza = await apagarRascunho(request, sessao.sessao.usuario.id, sessao.sessao.cabecalhos)
  if (limpeza !== null) return limpeza

  return responder(request, { ok: true }, 200, sessao.sessao.cabecalhos)
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
