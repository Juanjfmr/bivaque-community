import type { AvisoRecebido } from "@/lib/dados/avisos"
import type { NomeIcone } from "@/src/ds"

const ICONE_DO_TIPO: Readonly<Record<string, NomeIcone>> = {
  comment: "forum",
  group_admission: "groups",
  group_post: "groups",
  invitation_accepted: "family_restroom",
  event_rsvp: "event",
  event_change: "event",
  event_reminder: "event",
  event_invite: "event",
  direct_message: "chat_bubble",
  recommendation_reply: "forum",
  recommendation_request: "forum",
  service_request: "build",
  listing_alert: "sell",
  wanted_item: "chair",
  report_resolved: "verified_user",
  admission_rejected: "verified_user",
  verification_decision: "verified_user",
  moderation_decision: "warning",
  account_suspension: "warning",
  provider_suggestion_reviewed: "storefront",
}

/** Os lembretes são um tipo só; o alvo, terceira parte do grupo, diz do que falam. */
const ICONE_DO_LEMBRETE: Readonly<Record<string, NomeIcone>> = {
  provider: "thumb_up",
  listing: "event",
  moving_plan: "local_shipping",
}

export function iconeDoAviso({ tipo, grupo }: AvisoRecebido): NomeIcone {
  const icone =
    tipo === "reminder" ? ICONE_DO_LEMBRETE[grupo.split("|")[2] ?? ""] : ICONE_DO_TIPO[tipo]
  return icone ?? "notifications"
}
