import { scrubReportReason } from "@bivaque/domain"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"

// Prancha 56-web-confianca e spec C10: a denuncia do membro tem motivo de
// lista fechada — Spam, Conteúdo inadequado, Informação enganosa, Outro — e
// explicacao opcional com contador. `reports.reason` e um texto unico
// (20260802001600) e o contrato deste lote proibe migration, entao a
// categoria vive como prefixo legivel do motivo, no formato ja gravado pela
// UI do feed desde a RECON-016: "<Label>: <explicacao>". A tela de
// acompanhamento separa as duas metades aqui, e texto livre legado (fila do
// operador, denuncia de mensagem no chat) continua legivel como explicacao
// sem categoria.

export const REPORT_REASONS = [
  { value: "spam", label: "Spam" },
  { value: "conteudo-inadequado", label: "Conteúdo inadequado" },
  { value: "informacao-enganosa", label: "Informação enganosa" },
  { value: "outro", label: "Outro" },
] as const

export type ReportReasonValue = (typeof REPORT_REASONS)[number]["value"]

// Motivos próprios do anúncio, como no protótipo. Só valem para o alvo `listing`; os comuns acima
// continuam aceitos nele para o app já aberto no aparelho de alguém.
export const LISTING_REPORT_REASONS = [
  { value: "golpe", label: "Parece golpe" },
  { value: "ja-foi", label: "Já foi vendido ou doado" },
  { value: "foto-diferente", label: "Não é o que a foto mostra" },
  { value: "ofensa", label: "Ofensa ou assédio" },
  { value: "item-proibido", label: "Item proibido" },
] as const

export const EXPLANATION_MAX = 300

export const REPORT_TARGET_TYPES = [
  "post",
  "comment",
  "group",
  "message",
  "recommendation_request",
  "recommendation_reply",
  "provider_neighbor_note",
  "listing",
  "provider_day_offer",
] as const satisfies readonly Database["public"]["Enums"]["report_target_type"][]

export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number]

// O que "Minhas denúncias" sabe LER. É a lista de criação mais o relato sobre um negócio
// (V1-005): o relato nasce pela rota própria /api/app/negocios/[id]/relatos (com categoria) e não
// pela denúncia comum, por isso `provider_profile` não entra em REPORT_TARGET_TYPES (criação),
// mas a pessoa vê o próprio relato com o nome certo, e não como "Conteúdo".
export const OWN_REPORT_TARGET_TYPES = [
  ...REPORT_TARGET_TYPES,
  "provider_profile",
] as const satisfies readonly Database["public"]["Enums"]["report_target_type"][]

export type OwnReportTargetType = (typeof OWN_REPORT_TARGET_TYPES)[number]

export const TARGET_PRESENTATION: Record<ReportTargetType, { title: string; question: string }> = {
  post: { title: "Denunciar publicação", question: "esta publicação" },
  comment: { title: "Denunciar comentário", question: "este comentário" },
  group: { title: "Denunciar comunidade", question: "esta comunidade" },
  message: { title: "Denunciar mensagem", question: "esta mensagem" },
  recommendation_request: { title: "Denunciar pedido", question: "este pedido" },
  recommendation_reply: { title: "Denunciar resposta", question: "esta resposta" },
  provider_neighbor_note: { title: "Denunciar nota", question: "esta nota" },
  listing: { title: "Denunciar anúncio", question: "este anúncio" },
  provider_day_offer: { title: "Denunciar aviso de hoje", question: "este aviso" },
}

const TARGET_LABELS: Record<OwnReportTargetType, string> = {
  post: "Publicação",
  comment: "Comentário",
  group: "Comunidade",
  message: "Mensagem",
  recommendation_request: "Pedido",
  recommendation_reply: "Resposta",
  provider_neighbor_note: "Nota da vizinhança",
  provider_profile: "Negócio",
  listing: "Anúncio",
  provider_day_offer: "Aviso de hoje",
}

// Leitura em LOTE dos alvos, por tipo: uma consulta por tipo presente na página,
// nunca uma por linha (M2 da revisão da correção 1). O acesso continua sendo o
// da RLS do próprio membro — alvo que ele não vê simplesmente não volta.
async function readTargets(
  supabase: Client,
  targetType: OwnReportTargetType,
  ids: readonly string[],
): Promise<Map<string, string | null>> {
  const previas = new Map<string, string | null>()
  if (ids.length === 0) return previas
  switch (targetType) {
    case "post": {
      const { data, error } = await supabase.from("posts").select("id, content").in("id", ids)
      if (error) throw error
      for (const linha of (data ?? []) as Array<{ id: string; content: string }>) {
        previas.set(linha.id, linha.content)
      }
      return previas
    }
    case "comment": {
      const { data, error } = await supabase.from("comments").select("id, content").in("id", ids)
      if (error) throw error
      for (const linha of (data ?? []) as Array<{ id: string; content: string }>) {
        previas.set(linha.id, linha.content)
      }
      return previas
    }
    case "group": {
      const { data, error } = await supabase.from("groups").select("id, name").in("id", ids)
      if (error) throw error
      for (const linha of (data ?? []) as Array<{ id: string; name: string }>) {
        previas.set(linha.id, linha.name)
      }
      return previas
    }
    case "message": {
      const { data, error } = await supabase.from("dm_messages").select("id, content").in("id", ids)
      if (error) throw error
      for (const linha of (data ?? []) as Array<{ id: string; content: string }>) {
        previas.set(linha.id, linha.content)
      }
      return previas
    }
    case "recommendation_request": {
      const { data, error } = await supabase
        .from("recommendation_requests")
        .select("id, title")
        .in("id", ids)
      if (error) throw error
      for (const linha of (data ?? []) as Array<{ id: string; title: string }>) {
        previas.set(linha.id, linha.title)
      }
      return previas
    }
    case "recommendation_reply": {
      // A coluna é `body` (database.generated.ts), não `content`: o preview da
      // resposta nunca aparecia antes porque a consulta pedia uma coluna que não
      // existe. Corrigido junto com a leitura em lote (M2).
      const { data, error } = await supabase
        .from("recommendation_replies")
        .select("id, body")
        .in("id", ids)
      if (error) throw error
      for (const linha of (data ?? []) as Array<{ id: string; body: string }>) {
        previas.set(linha.id, linha.body)
      }
      return previas
    }
    case "provider_profile": {
      // O nome do negócio relatado, pela RLS da própria pessoa: negócio que ela já não enxerga
      // (por exemplo, ocultado pela moderação) volta sem prévia.
      const { data, error } = await supabase
        .from("provider_profiles")
        .select("id, display_name")
        .in("id", ids)
      if (error) throw error
      for (const linha of (data ?? []) as Array<{ id: string; display_name: string }>) {
        previas.set(linha.id, linha.display_name)
      }
      return previas
    }
    case "provider_neighbor_note": {
      // Só id e texto: o autor não tem grant de leitura e nunca chega a quem denuncia. A RLS
      // da nota (mesma cidade, negócio visível, não ocultada) decide se ela é denunciável.
      const { data, error } = await supabase
        .from("provider_neighbor_notes")
        .select("id, body")
        .in("id", ids)
      if (error) throw error
      for (const linha of (data ?? []) as Array<{ id: string; body: string }>) {
        previas.set(linha.id, linha.body)
      }
      return previas
    }
    case "listing": {
      // Só id e título: dono e endereço não viajam para a validação. A RLS do
      // anúncio (active, não ocultado, dentro da audiência) decide a visibilidade.
      const { data, error } = await supabase.from("listings").select("id, title").in("id", ids)
      if (error) throw error
      for (const linha of (data ?? []) as Array<{ id: string; title: string }>) {
        previas.set(linha.id, linha.title)
      }
      return previas
    }
    case "provider_day_offer": {
      // "O que tem hoje": a RLS só devolve a que está no ar, na cidade de quem lê.
      const { data, error } = await supabase
        .from("provider_day_offers")
        .select("id, body")
        .in("id", ids)
      if (error) throw error
      for (const linha of (data ?? []) as Array<{ id: string; body: string }>) {
        previas.set(linha.id, linha.body)
      }
      return previas
    }
  }
}

// Leitura do alvo pela RLS do proprio membro: existence check e preview na
// mesma consulta. Tipo fora da lista fechada nao tem consulta — recusa antes.
async function readTarget(
  supabase: Client,
  targetType: ReportTargetType,
  targetId: string,
): Promise<string | null> {
  return (await readTargets(supabase, targetType, [targetId])).get(targetId) ?? null
}

export function isReportTargetType(value: string): value is ReportTargetType {
  return (REPORT_TARGET_TYPES as readonly string[]).includes(value)
}

export function isOwnReportTargetType(value: string): value is OwnReportTargetType {
  return (OWN_REPORT_TARGET_TYPES as readonly string[]).includes(value)
}

export function reportReasonLabel(value: string, targetType?: string): string | null {
  const comum = REPORT_REASONS.find((reason) => reason.value === value)
  if (comum) return comum.label
  if (targetType !== "listing") return null
  return LISTING_REPORT_REASONS.find((reason) => reason.value === value)?.label ?? null
}

function isKnownLabel(label: string): boolean {
  return [...REPORT_REASONS, ...LISTING_REPORT_REASONS].some((item) => item.label === label)
}

export function composeReason(label: string, explanation: string): string {
  const trimmed = explanation.trim()
  return scrubReportReason(trimmed.length > 0 ? `${label}: ${trimmed}` : label)
}

// Metades do motivo para a tela de acompanhamento (prancha 56: "Motivo da
// denuncia" e "Sua explicacao" em blocos separados). Prefixo que nao casa com
// a lista fechada e texto livre legado: vira explicacao, nunca categoria
// inventada.
export function splitReason(reason: string): { label: string; explanation: string | null } {
  if (isKnownLabel(reason)) {
    return { label: reason, explanation: null }
  }
  const separator = reason.indexOf(": ")
  if (separator > 0) {
    const head = reason.slice(0, separator)
    if (isKnownLabel(head)) {
      const tail = reason.slice(separator + 2).trim()
      return { label: head, explanation: tail.length > 0 ? tail : null }
    }
  }
  return { label: "Motivo registrado", explanation: reason }
}

export type ReportInput = {
  targetType: string
  targetId: string
  reason: string
  explanation: string
}

export type ReportMutationError =
  | "sessao-expirada"
  | "motivo-invalido"
  | "alvo-invalido"
  | "explicacao-longa"
  | "ja-denunciado"
  | "proprio-conteudo"
  | "recusado"
  | "falha"

// Aceita apenas o vocabulario fechado; qualquer outro valor — inclusive por
// chamada direta sem interface — e recusado antes de tocar o banco.
export function validateReportInput(
  input: Pick<ReportInput, "reason" | "explanation"> & { targetType?: string },
): { ok: true; label: string; explanation: string } | { ok: false; error: ReportMutationError } {
  const label = reportReasonLabel(input.reason, input.targetType)
  if (!label) return { ok: false, error: "motivo-invalido" }
  const explanation = input.explanation.trim()
  if (explanation.length > EXPLANATION_MAX) return { ok: false, error: "explicacao-longa" }
  return { ok: true, label, explanation }
}

type Client = SupabaseClient<Database>

// O servidor confere o alvo pela leitura do proprio membro (RLS): linha que
// nao e visivel para ele nao e denunciavel por ele. Sem isso, qualquer uuid
// chutado entraria na fila do operador.
export async function validateReportTarget(
  supabase: Client,
  targetType: string,
  targetId: string,
): Promise<boolean> {
  if (!isReportTargetType(targetType)) return false
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
    return false
  }
  const preview = await readTarget(supabase, targetType, targetId)
  return preview !== null
}

export async function createReport(
  supabase: Client,
  input: ReportInput,
): Promise<{ ok: true; reportId: string } | { ok: false; error: ReportMutationError }> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "sessao-expirada" }

  const validated = validateReportInput(input)
  if (!validated.ok) return validated

  if (!(await validateReportTarget(supabase, input.targetType, input.targetId))) {
    return { ok: false, error: "alvo-invalido" }
  }

  const reason = composeReason(validated.label, validated.explanation)
  const { data, error } = await supabase
    .from("reports")
    .insert({
      target_type: input.targetType as Database["public"]["Enums"]["report_target_type"],
      target_id: input.targetId,
      reason,
    })
    .select("id")
    .single()

  if (error) {
    if (error.code === "23505") return { ok: false, error: "ja-denunciado" }
    // AUTHZ-007/AUTHZ-006: conta suspensa, exclusão pedida ou veto de escrita
    // chegam como 42501. É recusa da conta (403 com frase), não serviço fora —
    // o mesmo tratamento da denúncia de mensagem.
    if (error.code === "42501") return { ok: false, error: "recusado" }
    if (error.message.toLowerCase().includes("own content")) {
      return { ok: false, error: "proprio-conteudo" }
    }
    return { ok: false, error: "falha" }
  }
  return { ok: true, reportId: String((data as { id: string }).id) }
}

export type OwnReport = {
  id: string
  targetType: string
  targetLabel: string
  targetPreview: string | null
  targetHref: string | null
  reason: string
  status: "open" | "resolved"
  createdAt: string
  resolvedAt: string | null
}

const TARGET_HREF: Record<OwnReportTargetType, (id: string) => string | null> = {
  post: (id) => `/app/publicacao/${id}`,
  comment: () => null,
  group: (id) => `/app/grupo/${id}`,
  message: () => null,
  recommendation_request: (id) => `/app/pergunta/${id}`,
  recommendation_reply: () => null,
  provider_neighbor_note: () => null,
  provider_profile: (id) => `/app/negocio/${id}`,
  listing: (id) => `/app/anuncio/${id}`,
  provider_day_offer: () => null,
}

type ReportRow = {
  id: string
  target_type: string
  target_id: string
  reason: string
  status: string
  created_at: string
  resolved_at: string | null
}

export type OwnReportsPage = Readonly<{
  denuncias: OwnReport[]
  /** `created_at` da última linha quando a página encheu; `null` no fim. */
  proximo: string | null
}>

/** Tamanho da página, como em `/api/app/pedidos`. */
export const REPORTS_PAGE = 50

export async function listOwnReports(
  supabase: Client,
  depois: string | null = null,
): Promise<OwnReportsPage> {
  let consulta = supabase
    .from("reports")
    .select("id, target_type, target_id, reason, status, created_at, resolved_at")
    .order("created_at", { ascending: false })
    .limit(REPORTS_PAGE)
  // Cursor pelo `created_at` da última linha, que é a ordem mostrada. Empate no
  // mesmo microssegundo seria pulado; a decisão de denunciar em dois alvos no
  // mesmo microssegundo não acontece por ação humana.
  if (depois !== null) consulta = consulta.lt("created_at", depois)
  const { data, error } = await consulta
  if (error) throw new Error("reports-query-failed")
  const linhas = (data ?? []) as ReportRow[]
  return {
    denuncias: await hydrateOwnReports(supabase, linhas),
    proximo: linhas.length === REPORTS_PAGE ? (linhas.at(-1)?.created_at ?? null) : null,
  }
}

export async function getOwnReport(supabase: Client, reportId: string): Promise<OwnReport | null> {
  const { data, error } = await supabase
    .from("reports")
    .select("id, target_type, target_id, reason, status, created_at, resolved_at")
    .eq("id", reportId)
    .maybeSingle()
  if (error) throw new Error("reports-query-failed")
  if (!data) return null
  const [hydrated] = await hydrateOwnReports(supabase, [data as ReportRow])
  return hydrated ?? null
}

// O retorno ao denunciante contem apenas o que a prancha mostra: situacao,
// motivo e a propria explicacao. Resultado interno (nota do operador, acao
// hide/dismiss) e identidade de quem modera nao aparecem aqui — a RLS ja
// esconde as linhas alheias; a projecao abaixo esconde as colunas proprias.
async function hydrateOwnReports(supabase: Client, rows: ReportRow[]): Promise<OwnReport[]> {
  // Uma consulta por TIPO de alvo presente na página, com todos os ids de uma
  // vez — o custo não cresce com o número de linhas (M2).
  const idsPorTipo = new Map<OwnReportTargetType, Set<string>>()
  for (const row of rows) {
    if (!isOwnReportTargetType(row.target_type)) continue
    const ids = idsPorTipo.get(row.target_type) ?? new Set<string>()
    ids.add(row.target_id)
    idsPorTipo.set(row.target_type, ids)
  }
  const previews = new Map<string, string | null>()
  await Promise.all(
    [...idsPorTipo].map(async ([tipo, ids]) => {
      for (const [id, previa] of await readTargets(supabase, tipo, [...ids])) {
        previews.set(`${tipo}:${id}`, previa)
      }
    }),
  )

  return rows.map((row) => {
    const knownType: OwnReportTargetType | null = isOwnReportTargetType(row.target_type)
      ? row.target_type
      : null
    const preview = knownType ? (previews.get(`${knownType}:${row.target_id}`) ?? null) : null
    return {
      id: row.id,
      targetType: row.target_type,
      targetLabel: knownType ? TARGET_LABELS[knownType] : "Conteúdo",
      targetPreview: preview,
      targetHref: knownType ? TARGET_HREF[knownType](row.target_id) : null,
      reason: row.reason,
      status: row.status === "resolved" ? "resolved" : "open",
      createdAt: row.created_at,
      resolvedAt: row.resolved_at,
    }
  })
}

export type BlockedPerson = {
  userId: string
  displayName: string
  blockedAt: string
}

export async function listMyBlocks(supabase: Client): Promise<BlockedPerson[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase
    .from("dm_blocks")
    .select("blocked_user_id, created_at")
    .eq("blocker_user_id", user.id)
    .order("created_at", { ascending: false })
  if (error) throw new Error("blocks-query-failed")
  const rows = (data ?? []) as Array<{ blocked_user_id: string; created_at: string }>
  if (rows.length === 0) return []

  const { data: profiles } = await supabase
    .from("profiles")
    .select("user_id, display_name")
    .in(
      "user_id",
      rows.map((row) => row.blocked_user_id),
    )
  const names = new Map(
    ((profiles ?? []) as Array<{ user_id: string; display_name: string }>).map((profile) => [
      profile.user_id,
      profile.display_name,
    ]),
  )
  return rows.map((row) => ({
    userId: row.blocked_user_id,
    displayName: names.get(row.blocked_user_id) ?? "Membro",
    blockedAt: row.created_at,
  }))
}

export async function unblockPerson(supabase: Client, blockedUserId: string): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return false
  const { error } = await supabase
    .from("dm_blocks")
    .delete()
    .eq("blocker_user_id", user.id)
    .eq("blocked_user_id", blockedUserId)
  return !error
}
