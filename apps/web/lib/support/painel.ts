/**
 * Cursor da fila de chamados no painel: `status|criado_em|id` da última linha
 * entregue. A ordem do banco é abertos primeiro, mais antigos antes.
 */
export const TAMANHO_PAGINA_PAINEL = 25

export type SupportTicketStatus = "open" | "answered"

export type CursorDoPainel = Readonly<{
  status: SupportTicketStatus
  createdAt: string
  id: string
}>

export type LinhaParaCursor = Readonly<{
  status: SupportTicketStatus
  created_at: string
  id: string
}>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/

export function codificarCursor(linha: LinhaParaCursor): string {
  return `${linha.status}|${linha.created_at}|${linha.id}`
}

/** Cursor malformado é ignorado (volta à primeira página), nunca vira filtro. */
export function lerCursor(valor: string | null | undefined): CursorDoPainel | null {
  if (typeof valor !== "string") return null
  const partes = valor.split("|")
  if (partes.length !== 3) return null
  const [status, createdAt, id] = partes
  if (status !== "open" && status !== "answered") return null
  if (typeof createdAt !== "string" || !ISO.test(createdAt) || Number.isNaN(Date.parse(createdAt)))
    return null
  if (typeof id !== "string" || !UUID.test(id)) return null
  return { status, createdAt, id }
}

export function hrefDoPainel(depois: string | null = null): string {
  return depois === null
    ? "/support-tickets"
    : `/support-tickets?depois=${encodeURIComponent(depois)}`
}
