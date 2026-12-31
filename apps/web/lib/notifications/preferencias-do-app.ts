import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"

/**
 * As preferências de aviso que o app lê e grava (F09).
 *
 * O formato é o que a web antiga já usa: cinco tipos visíveis e a matriz
 * tipo × canal de `notification_channel_preferences`. A regra de entrega fica
 * onde sempre esteve (`private.notification_channel_allows` e
 * `lib/notifications/channel-preferences`); este módulo só persistência e
 * leitura.
 *
 * `push` é o terceiro canal. A entrega web já existe (RUN-188): quem entrega é o
 * outbox, com as chaves VAPID do servidor. A inscrição nativa de loja depende do
 * empacotamento e das chaves do dono, e ainda não existe.
 */

export const TIPOS_DO_AVISO = [
  "comments",
  "events",
  "product_news",
  "indications",
  "messages",
] as const
const CANAIS_DO_AVISO = ["in_app", "email", "push"] as const

type TipoDoAviso = (typeof TIPOS_DO_AVISO)[number]
type CanalDoAviso = (typeof CANAIS_DO_AVISO)[number]

type CanalDaPreferencia = Readonly<{
  notificationType: TipoDoAviso
  channel: CanalDoAviso
  enabled: boolean
}>

export type PreferenciasDoAviso = Readonly<{
  comments: boolean
  events: boolean
  productNews: boolean
  indications: boolean
  /** Mensagens diretas: `direct_message` no banco, `messages` na coluna. */
  messages: boolean
  /** Convite da Chave Familiar aceito (`invitation_updates`), só na central. */
  convites: boolean
  /** Das 22h às 7h, no fuso da cidade, nada de push (`private.in_quiet_hours`). */
  silencio: boolean
  /** Lembretes (`reminders`): fora de `channels`, que o app já instalado lê como lista fechada. */
  lembretes: boolean
  /** O canal celular dos lembretes na matriz; nasce desligado. */
  lembretesNoCelular: boolean
  /** "O que você procura" (`wanted_items`), também fora de `channels`. */
  procura: boolean
  procuraNoCelular: boolean
  resumoCidade: "off" | "daily" | "weekly"
  channels: readonly CanalDaPreferencia[]
}>

type Cliente = SupabaseClient<Database>

function ehTipo(valor: unknown): valor is TipoDoAviso {
  return typeof valor === "string" && (TIPOS_DO_AVISO as readonly string[]).includes(valor)
}

function ehCanal(valor: unknown): valor is CanalDoAviso {
  return typeof valor === "string" && (CANAIS_DO_AVISO as readonly string[]).includes(valor)
}

/**
 * Sem linha na matriz o canal segue o tipo — exceto o e-mail das indicações,
 * que é o resumo diário e nasce desligado, e o push, que nasce desligado e só
 * entrega com a escolha explícita do canal (ADR-20261107). Canal ligado que não
 * entrega é a tela que mente.
 */
function canalPadrao(
  tipoHabilitado: boolean,
  notificationType: TipoDoAviso,
  channel: CanalDoAviso,
): boolean {
  if (channel === "push") return false
  if (notificationType === "indications" && channel === "email") return false
  return tipoHabilitado
}

export async function lerPreferencias(
  client: Cliente,
  userId: string,
): Promise<PreferenciasDoAviso> {
  const [preferencia, matriz] = await Promise.all([
    client
      .from("notification_preferences")
      .select(
        "comments, events, product_news, indications, messages, invitation_updates, quiet_hours, reminders, wanted_items, city_digest_frequency",
      )
      .eq("user_id", userId)
      .maybeSingle(),
    client
      .from("notification_channel_preferences")
      .select("notification_type, channel, enabled")
      .eq("user_id", userId),
  ])
  if (preferencia.error) throw preferencia.error
  if (matriz.error) throw matriz.error

  const linha = preferencia.data
  const comments = linha?.comments ?? true
  const events = linha?.events ?? true
  const productNews = linha?.product_news ?? false
  const indications = linha?.indications ?? true
  const messages = linha?.messages ?? true
  const tipoHabilitado: Record<TipoDoAviso, boolean> = {
    comments,
    events,
    product_news: productNews,
    indications,
    messages,
  }

  const guardado = new Map(
    (matriz.data ?? []).map((item) => [`${item.notification_type}:${item.channel}`, item.enabled]),
  )
  const channels: CanalDaPreferencia[] = []
  for (const notificationType of TIPOS_DO_AVISO) {
    for (const channel of CANAIS_DO_AVISO) {
      channels.push({
        notificationType,
        channel,
        enabled:
          guardado.get(`${notificationType}:${channel}`) ??
          canalPadrao(tipoHabilitado[notificationType], notificationType, channel),
      })
    }
  }

  return {
    comments,
    events,
    productNews,
    indications,
    messages,
    convites: linha?.invitation_updates ?? true,
    silencio: linha?.quiet_hours ?? false,
    lembretes: linha?.reminders ?? true,
    procura: linha?.wanted_items ?? true,
    procuraNoCelular: guardado.get("wanted_items:push") ?? false,
    lembretesNoCelular: guardado.get("reminders:push") ?? false,
    resumoCidade: linha?.city_digest_frequency ?? "off",
    channels,
  }
}

/**
 * A pessoa configurou avisos? A condição é a EXISTÊNCIA da linha, não o valor
 * dos campos: tudo desligado é escolha gravada; só os padrões sem linha não
 * contam. O cartão Comece no Bivaque usa este fato, separado das preferências.
 */
export async function preferenciasConfiguradas(client: Cliente, userId: string): Promise<boolean> {
  const { data, error } = await client
    .from("notification_preferences")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle()
  if (error) throw error
  return data !== null
}

export type AtualizacaoDePreferencias = Readonly<{
  resumoCidade: "off" | "daily" | "weekly" | undefined
  comments: boolean
  events: boolean
  productNews: boolean
  indications: boolean
  messages: boolean
  /** Daqui para baixo, ausente (app instalado antes da escolha) não muda o que está gravado. */
  convites?: boolean | undefined
  silencio?: boolean | undefined
  lembretes?: boolean | undefined
  lembretesNoCelular?: boolean | undefined
  procura?: boolean | undefined
  procuraNoCelular?: boolean | undefined
  channels: readonly CanalDaPreferencia[] | null
}>

const ESCOLHAS_OPCIONAIS = [
  "convites",
  "silencio",
  "lembretes",
  "lembretesNoCelular",
  "procura",
  "procuraNoCelular",
] as const

/** Corpo do PATCH, ou `null` quando não é o que esta rota aceita. */
export function validarAtualizacao(
  corpo: Record<string, unknown>,
): AtualizacaoDePreferencias | null {
  const resumoCidade = corpo["resumoCidade"]
  if (
    resumoCidade !== undefined &&
    resumoCidade !== "off" &&
    resumoCidade !== "daily" &&
    resumoCidade !== "weekly"
  )
    return null
  const comments = corpo["comments"]
  const events = corpo["events"]
  const productNews = corpo["productNews"]
  const indications = corpo["indications"]
  const messages = corpo["messages"]
  if (
    typeof comments !== "boolean" ||
    typeof events !== "boolean" ||
    typeof productNews !== "boolean" ||
    typeof indications !== "boolean" ||
    typeof messages !== "boolean"
  ) {
    return null
  }

  const opcionais: Partial<Record<(typeof ESCOLHAS_OPCIONAIS)[number], boolean>> = {}
  for (const nome of ESCOLHAS_OPCIONAIS) {
    const valor = corpo[nome]
    if (valor === undefined) continue
    if (typeof valor !== "boolean") return null
    opcionais[nome] = valor
  }
  const tipos = { comments, events, productNews, indications, messages, ...opcionais }

  const brutos = corpo["channels"]
  if (brutos === undefined) {
    return { ...tipos, resumoCidade, channels: null }
  }
  if (!Array.isArray(brutos)) return null

  const vistos = new Set<string>()
  const channels: CanalDaPreferencia[] = []
  for (const bruto of brutos) {
    if (bruto === null || typeof bruto !== "object" || Array.isArray(bruto)) return null
    const item = bruto as Record<string, unknown>
    const notificationType = item["notificationType"]
    const channel = item["channel"]
    const enabled = item["enabled"]
    if (!ehTipo(notificationType) || !ehCanal(channel) || typeof enabled !== "boolean") return null
    const chave = `${notificationType}:${channel}`
    // Repetir o mesmo par não é erro; vale a última leitura, como a tela manda.
    if (vistos.has(chave)) return null
    vistos.add(chave)
    channels.push({ notificationType, channel, enabled })
  }
  return { ...tipos, resumoCidade, channels }
}

export async function salvarPreferencias(
  client: Cliente,
  userId: string,
  atualizacao: AtualizacaoDePreferencias,
): Promise<void> {
  const agora = new Date().toISOString()
  const { error: erroDaPreferencia } = await client.from("notification_preferences").upsert({
    user_id: userId,
    comments: atualizacao.comments,
    events: atualizacao.events,
    product_news: atualizacao.productNews,
    indications: atualizacao.indications,
    messages: atualizacao.messages,
    ...(atualizacao.convites === undefined ? {} : { invitation_updates: atualizacao.convites }),
    ...(atualizacao.silencio === undefined ? {} : { quiet_hours: atualizacao.silencio }),
    ...(atualizacao.procura === undefined ? {} : { wanted_items: atualizacao.procura }),
    ...(atualizacao.lembretes === undefined ? {} : { reminders: atualizacao.lembretes }),
    ...(atualizacao.resumoCidade === undefined
      ? {}
      : { city_digest_frequency: atualizacao.resumoCidade }),
    updated_at: agora,
  })
  if (erroDaPreferencia) throw erroDaPreferencia

  // Tipo desligado entrega por canal nenhum; a linha do canal acompanha o tipo.
  const tipoHabilitado: Record<TipoDoAviso, boolean> = {
    comments: atualizacao.comments,
    events: atualizacao.events,
    product_news: atualizacao.productNews,
    indications: atualizacao.indications,
    messages: atualizacao.messages,
  }
  const linhas = (atualizacao.channels ?? []).map((item) => ({
    user_id: userId,
    notification_type: item.notificationType as string,
    channel: item.channel,
    enabled:
      item.notificationType === "product_news"
        ? item.enabled
        : tipoHabilitado[item.notificationType] && item.enabled,
    updated_at: agora,
  }))
  // Desligar o tipo não apaga a escolha do celular: ligar de novo a traz de volta.
  for (const [notification_type, enabled] of [
    ["reminders", atualizacao.lembretesNoCelular],
    ["wanted_items", atualizacao.procuraNoCelular],
  ] as const) {
    if (enabled === undefined) continue
    linhas.push({ user_id: userId, notification_type, channel: "push", enabled, updated_at: agora })
  }
  if (linhas.length === 0) return
  const { error: erroDaMatriz } = await client
    .from("notification_channel_preferences")
    .upsert(linhas)
  if (erroDaMatriz) throw erroDaMatriz
}
