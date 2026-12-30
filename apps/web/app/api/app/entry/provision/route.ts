import { CODE_OF_CONDUCT_VERSION, CONSENT_VERSION } from "@bivaque/domain"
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
import { validateProvisionInput } from "../../../../../lib/onboarding/provision-validation"
import { provisionMember } from "../../../../../lib/onboarding/verifyAndProvision"
import { normalizarBairro } from "../../../../../lib/profile/bairro"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Provisionamento da entrada pelo app (LAN-F01): nome, cidade e momento viram
// vínculo, perfil e momento na MESMA transação, pela rota única que a web também
// usa (`provision_member_entry`). Só quem está VERIFICADO provisiona — a
// situação vem do banco, nunca do corpo. A validação é a mesma função da web
// (`validateProvisionInput`): cidade é código IBGE do catálogo, nunca texto
// livre; o momento e as datas seguem o CHECK da tabela.
//
// Ao concluir, o rascunho da entrada é apagado DENTRO de `provision_member_entry`,
// na mesma transação do vínculo (ADR-20261102): vale para esta rota, para a da web
// e para o convite familiar, e uma falha não deixa a entrada concluída com o
// rascunho para trás.
//
// O bairro é opcional e entra depois do vínculo, pelo cliente da SESSÃO: a policy
// do perfil só deixa a própria pessoa gravar, e ele nasce com "Mostrar meu bairro"
// desligado. Uma falha aqui não desfaz a entrada nem a segura.

const CORPO_MAXIMO = 8 * 1024

export async function POST(request: NextRequest): Promise<NextResponse> {
  const sessao = await exigirSessao(request)
  if (!sessao.ok) return sessao.resposta

  const porta = conferirEscrita(request, sessao.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)

  const lido = await lerCorpoJson(request, CORPO_MAXIMO)
  if (!lido.ok) return responder(request, { erro: "corpo-invalido" }, lido.status)

  const corpo = lido.corpo
  const cliente = clienteDeServicoOuNulo()
  if (cliente === null) return respostaIndisponivel(request)
  const userId = sessao.sessao.usuario.id

  const validacao = validateProvisionInput({
    ibgeCode: typeof corpo["ibge_code"] === "string" ? corpo["ibge_code"] : "",
    displayName: typeof corpo["display_name"] === "string" ? corpo["display_name"] : "",
    moment: typeof corpo["moment"] === "string" ? corpo["moment"] : "",
    arrivalDate: typeof corpo["arrival_date"] === "string" ? corpo["arrival_date"] : "",
    departureDate: typeof corpo["departure_date"] === "string" ? corpo["departure_date"] : "",
    destinationIbgeCode:
      typeof corpo["destination_ibge_code"] === "string" ? corpo["destination_ibge_code"] : "",
  })
  if (!validacao.ok) return responder(request, { erro: validacao.error }, 400)
  const bairro = normalizarBairro(corpo["neighborhood"])
  if (corpo["neighborhood"] !== undefined && bairro === null)
    return responder(request, { erro: "bairro-invalido" }, 400)

  const { data: aceitou, error: consentError } = await cliente.rpc("has_accepted_consent", {
    p_user_id: userId,
    p_consent_version: CONSENT_VERSION,
    p_code_of_conduct_version: CODE_OF_CONDUCT_VERSION,
  })
  if (consentError) {
    log.error("provision: consent read failed", { error: consentError.message, userId })
    return responder(request, { erro: "indisponivel" }, 503)
  }
  if (aceitou !== true) return responder(request, { erro: "aceite-pendente" }, 403)

  const { data: statusRows, error: statusError } = await cliente.rpc("read_verification_status", {
    p_user_id: userId,
  })
  if (statusError) {
    log.error("provision: verification read failed", { error: statusError.message, userId })
    return responder(request, { erro: "indisponivel" }, 503)
  }
  const status = (statusRows as { status: string }[] | null)?.[0]?.status ?? null
  if (status !== "verified") return responder(request, { erro: "verificacao-pendente" }, 403)

  const { data: cidade, error: cidadeError } = await cliente
    .from("localities")
    .select("id")
    .eq("ibge_code", validacao.ibgeCode as string)
    .maybeSingle()
  if (cidadeError) {
    log.error("provision: locality lookup failed", { error: cidadeError.message, userId })
    return responder(request, { erro: "indisponivel" }, 503)
  }
  if (cidade === null) return responder(request, { erro: "cidade-desconhecida" }, 400)

  let destinoId: string | null = null
  if (validacao.moment === "leaving") {
    const { data: destino, error: destinoError } = await cliente
      .from("localities")
      .select("id")
      .eq("ibge_code", validacao.destinationIbgeCode as string)
      .maybeSingle()
    if (destinoError) {
      log.error("provision: destination lookup failed", { error: destinoError.message, userId })
      return responder(request, { erro: "indisponivel" }, 503)
    }
    if (destino === null) return responder(request, { erro: "destino-desconhecido" }, 400)
    destinoId = destino.id
  }

  try {
    const resultado = await provisionMember(cliente, {
      userId,
      localityId: cidade.id,
      displayName: validacao.displayName as string,
      consentVersion: CONSENT_VERSION,
      entryMoment:
        validacao.moment === undefined
          ? undefined
          : {
              moment: validacao.moment,
              arrivalDate: validacao.arrivalDate ?? null,
              departureDate: validacao.departureDate ?? null,
              destinationLocalityId: destinoId,
            },
    })

    if (bairro !== null && validacao.moment === "resident") {
      const { error: bairroError } = await sessao.sessao.cliente
        .from("profiles")
        .update({ neighborhood: bairro, show_neighborhood: false })
        .eq("user_id", userId)
      if (bairroError)
        log.error("provision: neighborhood write failed", { code: bairroError.code, userId })
    }

    return responder(request, resultado, 200)
  } catch (erro: unknown) {
    log.error("provision failed", {
      error: erro instanceof Error ? erro.message : "unknown",
      userId,
    })
    return responder(request, { erro: "provisionamento-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
