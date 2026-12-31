import { createHash } from "node:crypto"
import { CODE_OF_CONDUCT_VERSION, CONSENT_VERSION } from "@bivaque/domain"
import type { NextRequest, NextResponse } from "next/server"
import type { Json } from "supabase/database.generated"
import {
  progressoDaLinha,
  progressoFinal,
  progressoInicial,
  validarProgresso,
} from "../../../../../lib/app-api/entry-progresso"
import { registrarFalhaDeLeitura } from "../../../../../lib/app-api/falha-de-leitura"
import {
  clienteDeServicoOuNulo,
  conferirEscrita,
  exigirSessao,
  opcoesDoApp,
  responder,
  respostaIndisponivel,
} from "../../../../../lib/app-api/rota-do-app"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Rascunho da entrada (LAN-F01, ADR-20261102-progresso-da-entrada).
//
// GET  — devolve o rascunho da sessão (ou o progresso inicial), lido com o
//        cliente do usuário: a RLS de `entry_progress` só deixa o dono ler. Quem
//        já tem vínculo com a cidade termina a entrada: o destino vem do estado
//        canônico (o vínculo), nunca do rascunho, e é a etapa final.
// PUT  — grava o rascunho da sessão. A tabela não tem grant nem policy de
//        escrita, então a gravação usa o cliente de serviço com autorização
//        explícita no código; o `user_id` vem SEMPRE da sessão resolvida no
//        servidor, nunca do corpo. É a única rota que escreve essa tabela.

const CORPO_MAXIMO = 32 * 1024

// Rascunho sem atividade por 30 dias não é retomada: é abandono.
const PRAZO_DO_RASCUNHO_MS = 30 * 24 * 60 * 60 * 1000

export async function GET(request: NextRequest): Promise<NextResponse> {
  const sessao = await exigirSessao(request)
  if (!sessao.ok) return sessao.resposta

  // O cliente do usuário carrega o JWT da sessão; as duas leituras passam pela
  // RLS (rascunho e vínculo próprios).
  const userId = sessao.sessao.usuario.id
  const [rascunho, vinculo] = await Promise.all([
    sessao.sessao.cliente
      .from("entry_progress")
      .select("versao, etapa, estado, updated_at")
      .eq("user_id", userId)
      .maybeSingle(),
    sessao.sessao.cliente
      .from("locality_memberships")
      .select("locality_id")
      .eq("user_id", userId)
      .limit(1)
      .maybeSingle(),
  ])

  if (rascunho.error || vinculo.error) {
    registrarFalhaDeLeitura("entry/progress", rascunho.error ?? vinculo.error)
    return responder(request, { autenticado: true, erro: "leitura-indisponivel" }, 503, {
      ...sessao.sessao.cabecalhos,
    })
  }

  // O aceite é um fato da SESSÃO, não do provedor de login nem do passo atual:
  // o app precisa distinguir "via email" (pré-selecionado pelo convite) de
  // "já aceitou os documentos" no retorno do provedor. Mesmo RPC e mesmas
  // versões oficiais de /cpf e /provision; falha na consulta é 503, nunca
  // `false` inventado — um `false` falso travaria a entrada de quem aceitou.
  let aceite: boolean
  try {
    const servicoDeAceite = clienteDeServicoOuNulo()
    if (servicoDeAceite === null) {
      return responder(request, { autenticado: true, erro: "leitura-indisponivel" }, 503, {
        ...sessao.sessao.cabecalhos,
      })
    }
    const { data, error } = await servicoDeAceite.rpc("has_accepted_consent", {
      p_user_id: userId,
      p_consent_version: CONSENT_VERSION,
      p_code_of_conduct_version: CODE_OF_CONDUCT_VERSION,
    })
    if (error) {
      registrarFalhaDeLeitura("entry/progress", error)
      return responder(request, { autenticado: true, erro: "leitura-indisponivel" }, 503, {
        ...sessao.sessao.cabecalhos,
      })
    }
    aceite = data === true
  } catch (erro) {
    registrarFalhaDeLeitura("entry/progress", erro)
    return responder(request, { autenticado: true, erro: "leitura-indisponivel" }, 503, {
      ...sessao.sessao.cabecalhos,
    })
  }

  // Rascunho abandonado expira em 30 dias (ADR-20261102, emenda de 05/11). O
  // prazo é aplicado no servidor, na leitura: a linha velha é apagada e deixa de
  // mandar a pessoa para uma etapa que ela não lembra.
  let linha = rascunho.data
  if (linha !== null && typeof linha.updated_at === "string") {
    const idade = Date.now() - Date.parse(linha.updated_at)
    if (Number.isFinite(idade) && idade > PRAZO_DO_RASCUNHO_MS) {
      const servico = clienteDeServicoOuNulo()
      if (servico === null) {
        return responder(request, { erro: "leitura-indisponivel" }, 503, sessao.sessao.cabecalhos)
      }
      const { error: limpezaError } = await servico
        .from("entry_progress")
        .delete()
        .eq("user_id", userId)
      if (limpezaError) {
        registrarFalhaDeLeitura("entry/progress", limpezaError)
        // Não ignora o erro da limpeza: se o rascunho vencido não sai, a pessoa
        // não deve continuar como se ele tivesse sido apagado.
        return responder(request, { erro: "leitura-indisponivel" }, 503, sessao.sessao.cabecalhos)
      }
      linha = null
    }
  }

  // ADR-20261101 §1: o servidor decide o destino pelo estado canônico. A
  // leitura converte marcadores v2 e os marcadores legados do servidor para os
  // passos v3 (ADR-20261122), sem migration: toda pessoa nova nasce com linha
  // v2 escrita pelo provisionamento. Sem rascunho, quem tem vínculo terminou.
  // Linha fora da forma ou de versão desconhecida é descartada pela conversão.
  const progresso =
    linha === null
      ? vinculo.data !== null
        ? progressoFinal()
        : progressoInicial()
      : progressoDaLinha(linha, vinculo.data !== null)

  // O provedor da sessão: quem entrou pelo Google não passa pela porta de
  // e-mail de novo. É `app_metadata.provider` do GoTrue, não algo do rascunho.
  const provedorBruto = sessao.sessao.usuario.appMetadata?.["provider"]
  const provedor =
    provedorBruto === "google" || provedorBruto === "apple" || provedorBruto === "email"
      ? provedorBruto
      : undefined

  // Identidade opaca da conta neste aparelho: a chave deriva do id no servidor
  // e nunca sai crua. O app usa só para separar cache e buscas recentes entre contas.
  const conta = createHash("sha256").update(`bivaque-app:${userId}`).digest("hex").slice(0, 32)

  return responder(
    request,
    {
      autenticado: true,
      via: sessao.sessao.via,
      aceite,
      conta,
      ...(provedor === undefined ? {} : { provedor }),
      progresso,
    },
    200,
    sessao.sessao.cabecalhos,
  )
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const sessao = await exigirSessao(request)
  if (!sessao.ok) return sessao.resposta

  const porta = conferirEscrita(request, sessao.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403, sessao.sessao.cabecalhos)

  let bruto: unknown
  try {
    const texto = await request.text()
    if (texto.length > CORPO_MAXIMO) {
      return responder(request, { erro: "grande-demais" }, 413, sessao.sessao.cabecalhos)
    }
    bruto = JSON.parse(texto)
  } catch {
    return responder(request, { erro: "corpo-invalido" }, 400, sessao.sessao.cabecalhos)
  }

  const validado = validarProgresso(bruto)
  if (!validado.ok) {
    return responder(request, { erro: validado.motivo }, 400, sessao.sessao.cabecalhos)
  }

  // Quem já tem vínculo com a cidade terminou (ou está terminando) a entrada:
  // gravar rascunho depois do provisionamento recriaria a linha que o
  // provisionamento deixou como marcador de etapa. A rota recusa, e a tela
  // deixou de salvar nesse ponto.
  const { data: vinculo, error: vinculoError } = await sessao.sessao.cliente
    .from("locality_memberships")
    .select("locality_id")
    .eq("user_id", sessao.sessao.usuario.id)
    .limit(1)
    .maybeSingle()
  if (vinculoError) {
    return responder(request, { erro: "leitura-indisponivel" }, 503, sessao.sessao.cabecalhos)
  }
  if (vinculo !== null) {
    return responder(request, { erro: "entrada-concluida" }, 409, sessao.sessao.cabecalhos)
  }

  // Cliente de serviço com autorização explícita: `entry_progress` não tem
  // grant de escrita para o cliente, e o dono da linha vem da sessão — se
  // chegasse do corpo, qualquer pessoa gravaria o rascunho de outra.
  const servico = clienteDeServicoOuNulo()
  if (servico === null) return respostaIndisponivel(request)
  const { error } = await servico.from("entry_progress").upsert(
    {
      user_id: sessao.sessao.usuario.id,
      versao: validado.progresso.versao,
      etapa: validado.progresso.etapa,
      estado: validado.progresso.estado as unknown as Json,
    },
    { onConflict: "user_id" },
  )

  if (error) {
    return responder(request, { erro: "gravacao-indisponivel" }, 503, sessao.sessao.cabecalhos)
  }

  return responder(
    request,
    { ok: true, progresso: validado.progresso },
    200,
    sessao.sessao.cabecalhos,
  )
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
