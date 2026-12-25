"use server"

import type { TipoDoCaso } from "../../../lib/admin/painel"
import {
  decideDocumentAction,
  purgeDocumentsAction,
  rejectPendingUserAction,
  reprocessUserAction,
} from "../admissions/actions"
import { decideBusinessRequest } from "../business-requests/actions"
import { decidirSugestao } from "../business-suggestions/[id]/actions"
import { applyCorrectionAction, rejectCorrectionAction } from "../guide-queue/correction-actions"
import { decideGuideEntry } from "../guide-queue/entry-actions"
import { resolveReport } from "../reports/actions"
import { responderChamado } from "../support-tickets/[id]/actions"
// Uma ação por caso: o formulário diz qual (`acao`) e aqui se chama a Server Action do fluxo,
// que reconfere operador e segundo fator. O resultado fica na própria tela.
import { endSuspensionAction, suspendAccountAction } from "../suspensions/actions"

export type Resultado = {
  status: "parado" | "ok" | "erro"
  mensagem: string
  /** Documento decidido com o arquivo ainda por descartar. */
  descartePendente?: boolean
}

const ERROS: Record<string, string> = {
  forbidden: "Sua conta não tem permissão para isto. Nada foi alterado.",
  "not-found": "Este caso mudou. Atualize a tela.",
  "eligibility-class-required": "Escolha a categoria que está no documento.",
  "rejection requires a reason": "Escreva o motivo da recusa.",
  "invalid-decision": "Escolha uma decisão.",
  "invalid-justification": "A justificativa vai até 1.000 caracteres.",
  "already-resolved": "Outra pessoa já encerrou esta denúncia.",
  "invalid-input": "Informe o motivo e um prazo de 1 a 365 dias.",
  conflict: "A conta já está suspensa.",
  "purge-pending": "Ainda há arquivo por descartar. Tente de novo.",
}

const ok = (mensagem: string): Resultado => ({ status: "ok", mensagem })
const falha = (codigo: string | undefined): Resultado => ({
  status: "erro",
  mensagem: ERROS[codigo ?? ""] ?? "Não foi possível registrar agora. Tente novamente.",
})
/** As ações em texto devolvem "" quando gravam. */
const doTexto = (texto: string, sucesso: string): Resultado =>
  texto === "" ? ok(sucesso) : { status: "erro", mensagem: texto }

export async function resolverCaso(
  tipo: TipoDoCaso,
  id: string,
  _anterior: Resultado,
  form: FormData,
): Promise<Resultado> {
  const acao = String(form.get("acao") ?? "")
  const motivo = String(form.get("motivo") ?? "")

  if (acao === "descartar") {
    const r = await purgeDocumentsAction()
    return r.ok ? ok("Arquivos descartados.") : { ...falha(r.error), descartePendente: true }
  }

  if (tipo === "document" || tipo === "verification") {
    if (tipo === "document" && (acao === "aprovar" || acao === "recusar-documento")) {
      const aprovar = acao === "aprovar"
      const r = await decideDocumentAction(
        id,
        aprovar ? "approved" : "rejected",
        aprovar ? "" : motivo,
        aprovar ? String(form.get("eligibilityClass") ?? "") : undefined,
      )
      if (!r.ok) return falha(r.error)
      const feito = aprovar
        ? "Documento aprovado."
        : "Documento recusado. A pessoa pode enviar outro."
      return r.warning
        ? { ...ok(`${feito} O arquivo ainda não foi descartado.`), descartePendente: true }
        : ok(feito)
    }
    const userId = tipo === "verification" ? id : String(form.get("userId") ?? "")
    if (acao === "reprocessar") {
      const r = await reprocessUserAction(userId)
      return r.ok ? ok("Verificação refeita.") : falha(r.error)
    }
    if (acao === "recusar-cadastro") {
      const r = await rejectPendingUserAction(userId, motivo)
      return r.ok ? ok("Cadastro recusado. A pessoa vê a situação no app.") : falha(r.error)
    }
    return falha("invalid-decision")
  }

  if (tipo === "report") {
    if (acao === "suspender") {
      const r = await suspendAccountAction(
        String(form.get("userId") ?? ""),
        motivo,
        Number(form.get("days")),
      )
      return r.ok ? ok("Conta suspensa. A pessoa recebeu um aviso.") : falha(r.error)
    }
    const r = await resolveReport(id, acao, motivo)
    return r.ok ? ok("Decisão registrada. Quem denunciou foi avisado.") : falha(r.error)
  }
  if (tipo === "support") {
    return doTexto(await responderChamado(id, "", form), "Resposta registrada.")
  }
  if (tipo === "business_suggestion") {
    form.set("decisao", acao)
    return doTexto(
      await decidirSugestao(id, "", form),
      acao === "publish" ? "Ficha publicada." : "Sugestão recusada.",
    )
  }
  if (tipo === "business_request") {
    form.set("decision", acao)
    return doTexto(
      await decideBusinessRequest(id, "", form),
      acao === "remove"
        ? "Ficha removida."
        : acao === "verify"
          ? "Pedido em verificação."
          : "Atendimento encerrado.",
    )
  }
  if (tipo === "guide_entry") {
    const r = await decideGuideEntry(id, acao === "approve" ? "approved" : "rejected", motivo)
    if (!r.ok) return falha(r.error)
    return ok(acao === "approve" ? "Publicado no Guia." : "Sugestão recusada.")
  }
  if (tipo === "guide_correction") {
    form.set("requestId", id)
    const previo = { status: "idle", message: "" } as const
    const r =
      acao === "apply"
        ? await applyCorrectionAction(previo, form)
        : await rejectCorrectionAction(previo, form)
    return { status: r.status === "ok" ? "ok" : "erro", mensagem: r.message }
  }
  return falha("invalid-decision")
}

/** Suspender ou reativar pela ficha; a conta vem da página, nunca digitada. */
export async function mudarSuspensao(
  userId: string,
  _anterior: Resultado,
  form: FormData,
): Promise<Resultado> {
  const motivo = String(form.get("motivo") ?? "")
  if (String(form.get("acao")) === "reativar") {
    const r = await endSuspensionAction(userId, motivo)
    return r.ok ? ok("Conta reativada. A pessoa recebeu um aviso.") : falha(r.error)
  }
  const r = await suspendAccountAction(userId, motivo, Number(form.get("days")))
  return r.ok ? ok("Conta suspensa. A pessoa recebeu um aviso.") : falha(r.error)
}
