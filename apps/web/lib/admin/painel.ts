// Leituras do painel do operador (fila única, histórico do caso, busca e ficha de membro).
// Cada função reconfere sessão de operador com segundo fator (aal2) antes de chamar o RPC de
// serviço. As escritas continuam nas Server Actions de cada fluxo em `app/(admin)`.
import { log } from "../logger"
import { createServerClient } from "../supabase/server"
import { requireOperatorId, UUID_RE } from "./operator"

export type PainelErro = "forbidden" | "invalid-input" | "not-found" | "unavailable"
export type PainelResultado<T> = { ok: true; data: T } | { ok: false; error: PainelErro }

export type TipoDoCaso =
  | "document"
  | "verification"
  | "support"
  | "report"
  | "business_suggestion"
  | "business_request"
  | "guide_entry"
  | "guide_correction"

export type ItemDaFila = {
  kind: TipoDoCaso
  /** Id do registro daquele tipo (documento, chamado, denúncia...); em `verification`, a conta. */
  id: string
  createdAt: string
  dueAt: string | null
  /** 0 relato de segurança, 1 com prazo, 2 sem prazo, 3 falha temporária. Já vem ordenada. */
  priority: number
  title: string
  detail: string
  /** Conta ligada ao caso, para abrir a ficha sem digitar ID. */
  memberId: string | null
  /** Quando a pessoa pediu o cadastro; só em documento e verificação. */
  signupAt: string | null
}

export type EventoDoCaso = {
  id: string
  action: string
  targetType: string
  targetId: string
  reason: string | null
  actorEmail: string | null
  createdAt: string
  expiresAt: string | null
}

export type MembroEncontrado = {
  userId: string
  displayName: string | null
  city: string | null
  state: string | null
  suspended: boolean
}

/** Lista fechada da ficha; o RPC `operator_read_member` é a fonte. */
export type FichaDeMembro = {
  user_id: string
  display_name: string | null
  joined_at: string
  city: { name: string; state: string } | null
  verification: { status: string; decided_at: string | null } | null
  signup: {
    step: string | null
    consent_accepted: boolean
    has_city: boolean
    has_profile: boolean
  }
  suspension: { since: string; expires_at: string | null } | null
  deletion: { requested_at: string; due_at: string } | null
  reports: { received: number; made: number }
  content: Record<
    "posts" | "comments" | "questions" | "replies" | "listings" | "events" | "groups",
    number
  >
  family: {
    role: "holder" | "dependent"
    user_id: string
    display_name: string | null
    status: "active" | "suspended" | "deletion_requested"
  }[]
  cases: {
    kind: "support" | "report"
    id: string
    relation: "opened" | "made" | "received"
    subject: string
    status: string
    created_at: string
  }[]
  history_target_ids: string[]
}

type Cliente = ReturnType<typeof createServerClient>

async function comoOperador<T>(
  consulta: (client: Cliente, operatorId: string) => Promise<PainelResultado<T>>,
): Promise<PainelResultado<T>> {
  const client = createServerClient()
  const operatorId = await requireOperatorId(client)
  if (!operatorId) return { ok: false, error: "forbidden" }
  return consulta(client, operatorId)
}

function falha(code: string | undefined, rotulo: string): { ok: false; error: PainelErro } {
  if (code === "42501") return { ok: false, error: "forbidden" }
  if (code === "22023") return { ok: false, error: "invalid-input" }
  log.error(rotulo, { code })
  return { ok: false, error: "unavailable" }
}

export const ITENS_POR_PAGINA = 100

export async function carregarFila(pagina = 1) {
  return comoOperador<{
    items: ItemDaFila[]
    total: number
    falhas: number
    temMais: boolean
  }>(async (client, operatorId) => {
    const antes = (pagina - 1) * ITENS_POR_PAGINA
    const { data, error } = await client.rpc("operator_queue", {
      p_operator_id: operatorId,
      p_limit: ITENS_POR_PAGINA,
      p_offset: antes,
    })
    if (error) return falha(error.code, "operator queue failed")
    const linhas = data ?? []
    return {
      ok: true,
      data: {
        total: linhas[0]?.total ?? 0,
        falhas: linhas[0]?.temporary_failures ?? 0,
        temMais: antes + linhas.length < (linhas[0]?.total ?? 0),
        items: linhas.map((l) => ({
          kind: l.kind as TipoDoCaso,
          id: l.id,
          createdAt: l.created_at,
          dueAt: l.due_at,
          priority: l.priority,
          title: l.title,
          detail: l.detail,
          memberId: l.member_id,
          signupAt: l.signup_at,
        })),
      },
    }
  })
}

export async function carregarHistorico(targetIds: string[]) {
  return comoOperador<EventoDoCaso[]>(async (client, operatorId) => {
    if (targetIds.length === 0 || !targetIds.every((id) => UUID_RE.test(id))) {
      return { ok: false, error: "invalid-input" }
    }
    const { data, error } = await client.rpc("operator_case_history", {
      p_operator_id: operatorId,
      p_target_ids: targetIds,
    })
    if (error) return falha(error.code, "operator history failed")
    return {
      ok: true,
      data: (data ?? []).map((l) => ({
        id: l.id,
        action: l.action,
        targetType: l.target_type,
        targetId: l.target_id,
        reason: l.reason,
        actorEmail: l.actor_email,
        createdAt: l.created_at,
        expiresAt: l.expires_at,
      })),
    }
  })
}

/** E-mail exato ou nome com 3 letras ou mais; até 20 resultados, com aviso se houver mais. Registrada. */
export async function buscarMembros(termo: string) {
  return comoOperador<{ membros: MembroEncontrado[]; temMais: boolean }>(
    async (client, operatorId) => {
      const limpo = termo.trim()
      if (limpo.length < 3 || limpo.length > 320) return { ok: false, error: "invalid-input" }
      const { data, error } = await client.rpc("operator_search_members", {
        p_operator_id: operatorId,
        p_query: limpo,
      })
      if (error) return falha(error.code, "operator member search failed")
      return {
        ok: true,
        data: {
          temMais: (data?.length ?? 0) > 20,
          membros: (data ?? []).slice(0, 20).map((l) => ({
            userId: l.user_id,
            displayName: l.display_name,
            city: l.city_name,
            state: l.state_code,
            suspended: l.suspended,
          })),
        },
      }
    },
  )
}

/** Cada chamada registra `member.view`; chame uma vez por abertura da ficha. */
export async function lerFicha(userId: string) {
  return comoOperador<FichaDeMembro>(async (client, operatorId) => {
    if (!UUID_RE.test(userId)) return { ok: false, error: "invalid-input" }
    const { data, error } = await client.rpc("operator_read_member", {
      p_operator_id: operatorId,
      p_user_id: userId,
    })
    if (error) return falha(error.code, "operator member read failed")
    if (!data) return { ok: false, error: "not-found" }
    return { ok: true, data: data as unknown as FichaDeMembro }
  })
}
