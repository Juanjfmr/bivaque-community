// Textos do painel do operador. Sem acesso a dados: serve ao servidor e ao navegador.
import type { TipoDoCaso } from "../../../lib/admin/painel"
import { rotuloDoAssuntoDeAjuda } from "../../../lib/support/topicos"

export const TIPOS: Record<TipoDoCaso, string> = {
  document: "Documento",
  verification: "Verificação",
  support: "Pedido de ajuda",
  report: "Denúncia",
  business_suggestion: "Sugestão de negócio",
  business_request: "Pedido sobre negócio",
  guide_entry: "Sugestão para o Guia",
  guide_correction: "Correção do Guia",
}

export function ehTipo(valor: string): valor is TipoDoCaso {
  return Object.hasOwn(TIPOS, valor)
}

export const CATEGORIAS_DO_GUIA: Record<string, string> = {
  school: "Colégio",
  hospital: "Hospital",
  transporter: "Transportadora",
  courier: "Despachante",
}

export const ALVOS_DE_DENUNCIA: Record<string, string> = {
  provider_profile: "Ficha de prestador",
  post: "Publicação",
  comment: "Comentário",
  group: "Grupo",
  message: "Mensagem privada",
  recommendation_request: "Pedido de indicação",
  recommendation_reply: "Resposta de indicação",
  provider_neighbor_note: "Nota da vizinhança",
  provider_referral_note: "Nota de indicação",
  listing: "Anúncio",
  provider_day_offer: "Aviso de hoje",
}

export const SITUACOES_DA_VERIFICACAO: Record<string, string> = {
  verified: "Confirmada",
  pending: "Em análise",
  temporary_error: "Falha temporária",
  rejected: "Recusada",
}

export const ACOES: Record<string, string> = {
  document_opened: "Documento aberto",
  document_approved: "Documento aprovado",
  document_rejected: "Documento recusado",
  document_purge_requested: "Descarte de documentos pedido",
  verification_reprocessed: "Verificação refeita",
  admission_rejected: "Cadastro recusado em definitivo",
  report_hide: "Conteúdo ocultado",
  report_dismiss: "Conteúdo mantido",
  report_remove: "Conteúdo removido",
  suspension_applied: "Conta suspensa",
  suspension_ended: "Suspensão encerrada",
  suspension_expired: "Suspensão encerrada pelo prazo",
  support_ticket_answered: "Pedido de ajuda respondido",
  provider_business_request_removed: "Ficha comunitária removida",
  provider_business_request_verifying: "Pedido enviado para verificação",
  provider_business_request_closed: "Atendimento encerrado",
  provider_business_request_closed_by_removal: "Encerrado junto com a remoção da ficha",
  provider_suggestion_published: "Sugestão publicada",
  provider_suggestion_rejected: "Sugestão recusada",
  guide_entry_approved: "Item do Guia publicado",
  guide_entry_rejected: "Item do Guia recusado",
  guide_correction_applied: "Correção publicada",
  guide_correction_rejected: "Correção recusada",
}

/** O banco guarda códigos em `title`/`detail`; aqui viram texto. */
export function textosDaFila(item: { kind: TipoDoCaso; title: string; detail: string }) {
  switch (item.kind) {
    case "support":
      return { titulo: rotuloDoAssuntoDeAjuda(item.title), detalhe: item.detail }
    case "report":
      return { titulo: ALVOS_DE_DENUNCIA[item.title] ?? item.title, detalhe: item.detail }
    case "business_request":
      return {
        titulo: item.title,
        detalhe: item.detail === "claim" ? "Quer assumir a ficha" : "Quer remover a ficha",
      }
    case "guide_entry":
      return { titulo: item.title, detalhe: CATEGORIAS_DO_GUIA[item.detail] ?? item.detail }
    default:
      return { titulo: item.title, detalhe: item.detail }
  }
}

export function rotuloDoCasoLigado(caso: {
  kind: "support" | "report"
  relation: "opened" | "made" | "received"
  subject: string
  status: string
}): string {
  const aberto = caso.status === "open" ? "aberto" : "encerrado"
  if (caso.kind === "support") return `Ajuda: ${rotuloDoAssuntoDeAjuda(caso.subject)} (${aberto})`
  const alvo = ALVOS_DE_DENUNCIA[caso.subject] ?? caso.subject
  const situacao = caso.status === "open" ? "aberta" : "encerrada"
  return `Denúncia ${caso.relation === "made" ? "feita" : "recebida"}: ${alvo} (${situacao})`
}

/** Sem nome, a data do cadastro é o que distingue um cartão do outro. */
export function semNome(titulo: string, cadastro: string | null): string {
  return titulo === "Sem nome" && cadastro ? `Sem nome · cadastro de ${quando(cadastro)}` : titulo
}

const relogio = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
})

export function quando(iso: string | null | undefined): string {
  if (!iso) return "data indisponível"
  const data = new Date(iso)
  return Number.isNaN(data.getTime()) ? "data indisponível" : relogio.format(data)
}

function intervalo(ms: number): string {
  const horas = Math.floor(ms / 3_600_000)
  if (horas >= 48) return `${Math.floor(horas / 24)} dias`
  if (horas >= 1) return `${horas} h`
  return `${Math.max(1, Math.floor(ms / 60_000))} min`
}

export function prazo(
  item: { createdAt: string; dueAt: string | null },
  agora: number,
): { texto: string; vencido: boolean } {
  if (item.dueAt) {
    const resta = Date.parse(item.dueAt) - agora
    return resta < 0
      ? { texto: `Vencido há ${intervalo(-resta)}`, vencido: true }
      : { texto: `Vence em ${intervalo(resta)}`, vencido: false }
  }
  return {
    texto: `Esperando há ${intervalo(Math.max(0, agora - Date.parse(item.createdAt)))}`,
    vencido: false,
  }
}

export const PASSOS_DO_CADASTRO: Record<string, string> = {
  conta: "Criando a conta",
  porta: "Criando a conta",
  email: "Criando a conta",
  codigo: "Criando a conta",
  aceite: "Criando a conta",
  vinculo: "Comprovando o vínculo",
  cpf: "Comprovando o vínculo",
  nome: "Comprovando o vínculo",
  verificacao: "Comprovando o vínculo",
  documento: "Enviando o documento",
  cidade: "Escolhendo a cidade",
  "previa-cidade": "Escolhendo a cidade",
  grupos: "Escolhendo grupos",
  interesses: "Escolhendo grupos",
  combinado: "Escolhendo grupos",
  "sugestoes-grupos": "Escolhendo grupos",
}

export function passoDoCadastro(signup: {
  step: string | null
  consent_accepted: boolean
  has_city: boolean
  has_profile: boolean
}): string {
  if (signup.step && PASSOS_DO_CADASTRO[signup.step]) {
    return `Parou em: ${PASSOS_DO_CADASTRO[signup.step]}`
  }
  if (signup.has_city && signup.has_profile) return "Concluído"
  if (!signup.consent_accepted) return "Não aceitou os termos ainda"
  return "Aceitou os termos; falta cidade ou perfil"
}
