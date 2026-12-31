import { describe, expect, it, vi } from "vitest"
import {
  lerPreferencias,
  preferenciasConfiguradas,
  salvarPreferencias,
  TIPOS_DO_AVISO,
  validarAtualizacao,
} from "../../../apps/web/lib/notifications/preferencias-do-app"

// A matriz tipo × canal do app (F09-A): `messages` é o par do `direct_message`
// do banco (`preferenceKeyForOutboxType`), e a coluna `notification_preferences.
// messages` já existia — o que faltava era o tipo no contrato, no espelho da
// tela e no upsert. Um campo aditivo exige TODOS os caminhos; este teste cobre a
// leitura, a validação do corpo e a gravação.

type LinhaDaPreferencia = {
  comments: boolean
  events: boolean
  product_news: boolean
  indications: boolean
  messages: boolean
  invitation_updates: boolean
  quiet_hours: boolean
  reminders: boolean
  wanted_items: boolean
  city_digest_frequency: "off" | "daily" | "weekly"
}

function cliente(opcoes: { linha?: LinhaDaPreferencia | null; matriz?: unknown[] } = {}) {
  const selects: { tabela: string; colunas: string }[] = []
  const upserts: { tabela: string; valor: unknown }[] = []

  function builder(tabela: string) {
    const q: Record<string, unknown> = {}
    q["select"] = (colunas: string) => {
      selects.push({ tabela, colunas })
      return q
    }
    q["eq"] = () => q
    q["maybeSingle"] = async () => ({
      data: tabela === "notification_preferences" ? (opcoes.linha ?? null) : null,
      error: null,
    })
    q["upsert"] = async (valor: unknown) => {
      upserts.push({ tabela, valor })
      return { error: null }
    }
    // biome-ignore lint/suspicious/noThenProperty: o builder do PostgREST é aguardável
    Object.defineProperty(q, "then", {
      value: (resolve: (valor: unknown) => unknown) =>
        Promise.resolve(
          resolve({
            data: tabela === "notification_channel_preferences" ? (opcoes.matriz ?? []) : null,
            error: null,
          }),
        ),
    })
    return q
  }

  return { client: { from: vi.fn(builder) } as never, selects, upserts }
}

const LINHA: LinhaDaPreferencia = {
  comments: true,
  events: false,
  product_news: false,
  indications: true,
  messages: false,
  invitation_updates: false,
  quiet_hours: true,
  reminders: false,
  wanted_items: false,
  city_digest_frequency: "weekly",
}

describe("preferências de aviso do app", () => {
  it("lista messages entre os tipos, e a matriz tem três canais para ele", async () => {
    expect(TIPOS_DO_AVISO).toContain("messages")
    const mock = cliente()
    const lidas = await lerPreferencias(mock.client, "user-1")
    expect(lidas.channels.filter((canal) => canal.notificationType === "messages")).toHaveLength(3)
  })

  it("lê a coluna messages, que antes não era selecionada", async () => {
    const mock = cliente({ linha: LINHA })
    const lidas = await lerPreferencias(mock.client, "user-1")
    expect(mock.selects).toContainEqual({
      tabela: "notification_preferences",
      colunas: expect.stringContaining("messages"),
    })
    expect(lidas.messages).toBe(false)
    expect(
      lidas.channels.find(
        (canal) => canal.notificationType === "messages" && canal.channel === "in_app",
      ),
    ).toMatchObject({ enabled: false })
  })

  it("sem linha gravada, mensagens nasce ligada no app e desligada no push", async () => {
    const lidas = await lerPreferencias(cliente().client, "user-1")
    expect(lidas.messages).toBe(true)
    expect(
      lidas.channels.find(
        (canal) => canal.notificationType === "messages" && canal.channel === "push",
      ),
    ).toMatchObject({ enabled: false })
  })

  it("o corpo do PATCH exige messages, como exige os outros tipos", () => {
    const base = { comments: true, events: true, productNews: false, indications: true }
    expect(validarAtualizacao(base)).toBeNull()
    expect(validarAtualizacao({ ...base, messages: "sim" })).toBeNull()
    expect(validarAtualizacao({ ...base, messages: false })).toMatchObject({ messages: false })
    expect(
      validarAtualizacao({
        ...base,
        messages: true,
        channels: [{ notificationType: "mentions", channel: "in_app", enabled: true }],
      }),
    ).toBeNull()
  })

  it("grava messages na coluna e na matriz, desligando o canal do tipo desligado", async () => {
    const mock = cliente()
    await salvarPreferencias(mock.client, "user-1", {
      comments: true,
      events: true,
      productNews: false,
      indications: true,
      messages: false,
      resumoCidade: undefined,
      channels: [{ notificationType: "messages", channel: "email", enabled: true }],
    })
    expect(mock.upserts[0]).toMatchObject({
      tabela: "notification_preferences",
      valor: expect.objectContaining({ messages: false }),
    })
    expect(mock.upserts[1]).toMatchObject({
      tabela: "notification_channel_preferences",
      valor: [expect.objectContaining({ notification_type: "messages", enabled: false })],
    })
  })
})

describe("Chave Familiar e horário de silêncio", () => {
  const base = {
    comments: true,
    events: true,
    productNews: false,
    indications: true,
    messages: true,
  }

  it("sem linha, o convite aceito avisa e o silêncio está desligado", async () => {
    expect(await lerPreferencias(cliente().client, "user-1")).toMatchObject({
      convites: true,
      silencio: false,
    })
    expect(await lerPreferencias(cliente({ linha: LINHA }).client, "user-1")).toMatchObject({
      convites: false,
      silencio: true,
    })
  })

  it("aceita só booleano e grava nas colunas", async () => {
    expect(validarAtualizacao({ ...base, silencio: "sim" })).toBeNull()
    expect(validarAtualizacao({ ...base, convites: 1 })).toBeNull()
    const atualizacao = validarAtualizacao({ ...base, convites: false, silencio: true })
    if (atualizacao === null) throw new Error("corpo válido recusado")
    const mock = cliente()
    await salvarPreferencias(mock.client, "user-1", atualizacao)
    expect(mock.upserts[0]?.valor).toMatchObject({ invitation_updates: false, quiet_hours: true })
  })

  it("app antigo, sem os campos, não mexe no que está gravado", async () => {
    const atualizacao = validarAtualizacao(base)
    if (atualizacao === null) throw new Error("corpo válido recusado")
    const mock = cliente()
    await salvarPreferencias(mock.client, "user-1", atualizacao)
    expect(mock.upserts[0]?.valor).not.toHaveProperty("invitation_updates")
    expect(mock.upserts[0]?.valor).not.toHaveProperty("quiet_hours")
  })
})

describe("Lembretes e o que você procura", () => {
  const base = {
    comments: true,
    events: true,
    productNews: false,
    indications: true,
    messages: true,
  }

  it("nascem ligados na central e desligados no celular, fora da lista de canais", async () => {
    const lidas = await lerPreferencias(cliente().client, "user-1")
    expect(lidas).toMatchObject({
      lembretes: true,
      lembretesNoCelular: false,
      procura: true,
      procuraNoCelular: false,
    })
    // O app já instalado recusa a resposta inteira se achar em `channels` um tipo que não conhece.
    expect([...new Set(lidas.channels.map((canal) => canal.notificationType))].sort()).toEqual(
      [...TIPOS_DO_AVISO].sort(),
    )
    const matriz = ["reminders", "wanted_items"].map((notification_type) => ({
      notification_type,
      channel: "push",
      enabled: true,
    }))
    expect(await lerPreferencias(cliente({ linha: LINHA, matriz }).client, "u")).toMatchObject({
      lembretes: false,
      lembretesNoCelular: true,
      procura: false,
      procuraNoCelular: true,
    })
  })

  it("grava a coluna e o celular na matriz, e recusa o que não é booleano", async () => {
    expect(validarAtualizacao({ ...base, lembretes: "sim" })).toBeNull()
    expect(validarAtualizacao({ ...base, procura: null })).toBeNull()
    expect(validarAtualizacao({ ...base, lembretesNoCelular: 1 })).toBeNull()
    const atualizacao = validarAtualizacao({
      ...base,
      lembretes: false,
      lembretesNoCelular: true,
      procura: false,
      procuraNoCelular: false,
    })
    if (atualizacao === null) throw new Error("corpo válido recusado")
    const mock = cliente()
    await salvarPreferencias(mock.client, "user-1", atualizacao)
    expect(mock.upserts[0]?.valor).toMatchObject({ reminders: false, wanted_items: false })
    expect(mock.upserts[1]?.valor).toEqual([
      expect.objectContaining({ notification_type: "reminders", channel: "push", enabled: true }),
      expect.objectContaining({
        notification_type: "wanted_items",
        channel: "push",
        enabled: false,
      }),
    ])
  })

  it("app antigo, sem os campos, não mexe no que está gravado", async () => {
    const atualizacao = validarAtualizacao(base)
    if (atualizacao === null) throw new Error("corpo válido recusado")
    const mock = cliente()
    await salvarPreferencias(mock.client, "user-1", atualizacao)
    expect(mock.upserts).toHaveLength(1)
    expect(mock.upserts[0]?.valor).not.toHaveProperty("reminders")
    expect(mock.upserts[0]?.valor).not.toHaveProperty("wanted_items")
  })
})

describe("configurado: a linha gravada, não os padrões", () => {
  it("sem linha não está configurado, mesmo com os padrões ligados", async () => {
    const mock = cliente({ linha: null })
    expect(await preferenciasConfiguradas(mock.client, "user-1")).toBe(false)
    expect(mock.selects).toContainEqual({
      tabela: "notification_preferences",
      colunas: "user_id",
    })
  })

  it("linha gravada conta, inclusive com tudo desligado", async () => {
    const desligada: LinhaDaPreferencia = {
      comments: false,
      events: false,
      product_news: false,
      indications: false,
      messages: false,
      invitation_updates: false,
      quiet_hours: false,
      city_digest_frequency: "off",
    }
    const mock = cliente({ linha: desligada })
    expect(await preferenciasConfiguradas(mock.client, "user-1")).toBe(true)
  })

  it("falha na leitura propaga para a rota devolver 503", async () => {
    const client = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: { message: "db offline" } }),
          }),
        }),
      }),
    }
    await expect(preferenciasConfiguradas(client as never, "user-1")).rejects.toMatchObject({
      message: "db offline",
    })
  })
})
