import { CODE_OF_CONDUCT_VERSION, CONSENT_VERSION, isValidCpf } from "@bivaque/domain"
import { NextResponse } from "next/server"
import { log } from "../../../lib/logger"
import { validateProvisionInput } from "../../../lib/onboarding/provision-validation"
import {
  acceptFamilyInvitationAndProvision,
  addToWaitlist,
  provisionMember,
  verifyEligibility,
} from "../../../lib/onboarding/verifyAndProvision"
import { withoutReason } from "../../../lib/portal/browser-outcome"
import { normalizarNome, validarNome } from "../../../lib/profile/nome"
import { createServerClient } from "../../../lib/supabase/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

interface OnboardingRequestBody {
  action?: string
  cpf?: string
  token?: string
  email?: string
  city_name?: string
  state_code?: string
  display_name?: string
  ibge_code?: string
  // PORT-005 (ADR-20261022, item 3): o momento da entrada.
  moment?: string
  arrival_date?: string
  departure_date?: string
  destination_ibge_code?: string
}

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  const supabase = createServerClient()

  const token = authHeader.slice(7)

  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser(token)

  if (authError || !authUser) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  const userId = authUser.id

  let body: OnboardingRequestBody
  try {
    body = (await request.json()) as OnboardingRequestBody
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 })
  }

  const action = body.action

  // The consent cookie is a navigation shortcut (middleware), never the
  // authority. The check below uses the deployed constant versions, so a
  // forged or stale cookie cannot accept on the user's behalf —
  // has_accepted_consent still requires a real acceptance row for both
  // current versions (D2 Task 3 single source).
  const consentVersion = CONSENT_VERSION
  const codeOfConductVersion = CODE_OF_CONDUCT_VERSION

  try {
    const { data: hasAcceptedConsent } = await supabase.rpc("has_accepted_consent", {
      p_user_id: userId,
      p_consent_version: consentVersion,
      p_code_of_conduct_version: codeOfConductVersion,
    })

    if (!hasAcceptedConsent) {
      return NextResponse.json({ error: "consent is required" }, { status: 403 })
    }

    if (action === "verify-cpf") {
      const cpf = body.cpf
      if (typeof cpf !== "string" || cpf.length === 0) {
        return NextResponse.json({ error: "cpf is required" }, { status: 400 })
      }
      if (!isValidCpf(cpf)) {
        return NextResponse.json({ error: "cpf is invalid" }, { status: 400 })
      }

      const result = await verifyEligibility(supabase, { userId, cpf, consentVersion })
      if (
        result.outcome.status === "temporary_error" &&
        result.outcome.errorCode === "INVALID_KEY"
      ) {
        log.error("Portal verification unavailable: API key not configured", {
          action: "verify-cpf",
        })
      }
      // O motivo técnico fica no log do servidor, nunca no navegador
      // (ADR-20260922-identidade-quando-portal-falha): a tela decide pelo status e
      // pelo errorCode, e "Portal API key not configured" é detalhe de configuração.
      return NextResponse.json({ outcome: withoutReason(result.outcome) })
    }

    if (action === "provision") {
      // Só quem foi VERIFICADO vira membro. Esta rota conferia apenas o
      // consentimento, e qualquer conta logada — nunca verificada, pendente,
      // recusada ou prestador — ganhava membership e perfil chamando
      // `provision` direto (achado CRITICAL da auditoria de 22/09/2026,
      // reproduzido). A situação vem do banco, pelo usuário do token; o corpo
      // não diz nada sobre ela. Resposta genérica: não conta em que estado a
      // pessoa está. O convite familiar provisiona por outro ramo.
      const { data: statusRows, error: statusError } = await supabase.rpc(
        "read_verification_status",
        { p_user_id: userId },
      )
      if (statusError) {
        throw new Error(`Failed to read verification status: ${statusError.message}`)
      }
      const verificationStatus = (statusRows as { status: string }[] | null)?.[0]?.status ?? null
      if (verificationStatus !== "verified") {
        return NextResponse.json({ error: "verification is required" }, { status: 403 })
      }

      // P0 Task 5: o passo pós-elegibilidade. A localidade é validada contra o
      // catálogo canônico ANTES de provisionar — nunca texto livre de cidade,
      // e nunca um código de formato certo mas ausente do catálogo.
      //
      // PORT-005: o momento da entrada entra na mesma validação. Chegando pede a
      // data de chegada; Saindo pede a data de saída e um destino diferente da
      // cidade escolhida; Moro aqui não aceita data nem destino. A coerência é
      // a mesma do CHECK de public.member_entry_moments.
      const validation = validateProvisionInput({
        ibgeCode: typeof body.ibge_code === "string" ? body.ibge_code : "",
        displayName: typeof body.display_name === "string" ? body.display_name : "",
        moment: typeof body.moment === "string" ? body.moment : "",
        arrivalDate: typeof body.arrival_date === "string" ? body.arrival_date : "",
        departureDate: typeof body.departure_date === "string" ? body.departure_date : "",
        destinationIbgeCode:
          typeof body.destination_ibge_code === "string" ? body.destination_ibge_code : "",
      })

      if (!validation.ok) {
        return NextResponse.json({ error: validation.error }, { status: 400 })
      }

      const localityCode = validation.ibgeCode as string
      const { data: locality, error: localityError } = await supabase
        .from("localities")
        .select("id, ibge_code")
        .eq("ibge_code", localityCode)
        .maybeSingle()

      if (localityError) {
        throw new Error(`Failed to validate locality: ${localityError.message}`)
      }
      if (!locality) {
        // Formato certo mas ausente do catálogo: 400, sem eco de mensagem de banco.
        return NextResponse.json({ error: "locality is unknown" }, { status: 400 })
      }

      // O destino da saída também é cidade do catálogo: mesma conferência de
      // existência, e nenhuma mensagem de banco sai daqui.
      let destinationLocalityId: string | null = null
      if (validation.moment === "leaving") {
        const destinationCode = validation.destinationIbgeCode as string
        const { data: destination, error: destinationError } = await supabase
          .from("localities")
          .select("id, ibge_code")
          .eq("ibge_code", destinationCode)
          .maybeSingle()

        if (destinationError) {
          throw new Error(`Failed to validate destination: ${destinationError.message}`)
        }
        if (!destination) {
          return NextResponse.json({ error: "destination is unknown" }, { status: 400 })
        }
        destinationLocalityId = destination.id
      }

      const result = await provisionMember(supabase, {
        userId,
        localityId: locality.id,
        displayName: validation.displayName as string,
        consentVersion,
        entryMoment:
          validation.moment === undefined
            ? undefined
            : {
                moment: validation.moment,
                arrivalDate: validation.arrivalDate ?? null,
                departureDate: validation.departureDate ?? null,
                destinationLocalityId,
              },
      })
      return NextResponse.json(result)
    }

    if (action === "accept-family-invite") {
      const tokenHex = body.token
      if (typeof tokenHex !== "string" || tokenHex.length === 0) {
        return NextResponse.json({ error: "token is required" }, { status: 400 })
      }

      const displayName = body.display_name
      if (typeof displayName !== "string" || displayName.trim().length < 2) {
        return NextResponse.json({ error: "display_name is required" }, { status: 400 })
      }
      const problema = validarNome(displayName)
      if (problema !== null) {
        return NextResponse.json({ error: problema }, { status: 400 })
      }

      const result = await acceptFamilyInvitationAndProvision(supabase, {
        tokenHex,
        userId,
        displayName: normalizarNome(displayName),
        consentVersion,
      })
      return NextResponse.json(result)
    }

    if (action === "join-waitlist") {
      const email = body.email
      const cityName = body.city_name
      const stateCode = body.state_code

      if (typeof email !== "string" || email.length === 0) {
        return NextResponse.json({ error: "email is required" }, { status: 400 })
      }

      if (typeof cityName !== "string" || cityName.length === 0) {
        return NextResponse.json({ error: "city_name is required" }, { status: 400 })
      }

      if (typeof stateCode !== "string" || (stateCode.length !== 0 && stateCode.length !== 2)) {
        return NextResponse.json({ error: "state_code is invalid" }, { status: 400 })
      }

      const result = await addToWaitlist(supabase, email, cityName, stateCode)
      return NextResponse.json(result)
    }

    return NextResponse.json({ error: "unknown action" }, { status: 400 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "internal server error"
    log.error("onboarding request failed", { error: message, action: body.action as string })

    // D2 Task 5: the four family-invite sad paths and the email-divergence
    // case map to a human HTTP status. The route never echoes the database
    // message — only the logged message carries that detail. The
    // e-mail-divergence case (P0001) deliberately returns the same response
    // as not_found, so a forwarded link cannot distinguish "token errado" de
    // "token certo, pessoa errada".
    const err = error as { code?: string; message?: string }
    if (action === "accept-family-invite") {
      switch (err.code) {
        case "P0001":
        case "42501":
          return NextResponse.json(
            { error: "Este convite não existe. Peça um novo ao titular." },
            { status: 404 },
          )
        case "P0002":
          return NextResponse.json(
            { error: "Este convite expirou. Peça um novo ao titular." },
            { status: 410 },
          )
        case "P0003":
          return NextResponse.json({ error: "Este convite já foi usado." }, { status: 409 })
        case "P0004":
          return NextResponse.json(
            { error: "Este convite foi cancelado pelo titular." },
            { status: 410 },
          )
        default:
          break
      }
    }

    // Generic 500: never echo the database message in the body. The detail
    // is in the log; the user sees a stable, internal-error string.
    return NextResponse.json({ error: "internal server error" }, { status: 500 })
  }
}
