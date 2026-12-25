// Leitura de um caso. Um caso decidido continua abrindo: mostra o que ainda existe e o registro
// das ações. "Não encontrado" só quando não há dado nem registro.
import { scrubReportReason } from "@bivaque/domain"
import { UUID_RE } from "../../../lib/admin/operator"
import { carregarHistorico, type EventoDoCaso, type TipoDoCaso } from "../../../lib/admin/painel"
import {
  CATEGORY_LABELS,
  deadlineLabel,
  familiesLabel,
  resolveTargets,
} from "../../../lib/admin/report-targets"
import { loadGuideCorrectionQueue } from "../../../lib/guide/guide-article"
import { BUCKET_FOTOS_DAS_SUGESTOES } from "../../../lib/providers/sugestoes-negocio"
import type { createServerClient } from "../../../lib/supabase/server"
import { rotuloDoAssuntoDeAjuda } from "../../../lib/support/topicos"
import {
  ALVOS_DE_DENUNCIA,
  CATEGORIAS_DO_GUIA,
  quando,
  SITUACOES_DA_VERIFICACAO,
  TIPOS,
} from "./rotulos"

type Cliente = ReturnType<typeof createServerClient>

export type Acoes =
  | { tipo: "nenhuma" }
  | { tipo: "document"; podeRecusarCadastro: boolean }
  | { tipo: "verification" }
  | { tipo: "support"; telefone: boolean }
  | { tipo: "report"; nota: boolean }
  | {
      tipo: "business_suggestion"
      nome: string
      categoria: string
      bairro: string
      telefone: string | null
    }
  | { tipo: "business_request"; decisoes: ("remove" | "verify" | "close")[] }
  | { tipo: "guide_entry" }
  | {
      tipo: "guide_correction"
      entryId: string
      secao: { titulo: string; corpo: string } | null
      resumo: string
    }

export type Caso = {
  titulo: string
  aberto: boolean
  memberId: string | null
  fatos: [string, string][]
  textos: { titulo: string; texto: string }[]
  avisos: string[]
  links: { rotulo: string; href: string; externo?: boolean; botao?: boolean }[]
  foto: string | null
  acoes: Acoes
  historico: EventoDoCaso[] | null
}

type Parcial = Partial<Omit<Caso, "historico">> & { titulo: string; aberto: boolean }
export type LeituraDoCaso = Caso | "erro" | "nao-encontrado" | { irPara: string }

const vazio = { memberId: null, fatos: [], textos: [], avisos: [], links: [], foto: null }

async function emailDa(client: Cliente, userId: string) {
  const { data, error } = await client.auth.admin.getUserById(userId)
  return error ? "indisponível no momento" : (data.user?.email ?? "sem e-mail")
}

async function nomeDe(client: Cliente, userId: string) {
  const { data } = await client
    .from("profiles")
    .select("display_name")
    .eq("user_id", userId)
    .maybeSingle()
  return data?.display_name ?? null
}

async function documento(
  client: Cliente,
  id: string,
  membro: string | null,
): Promise<Parcial | "erro"> {
  const [fila, docs] = await Promise.all([
    client.rpc("list_verification_queue"),
    client.rpc("list_verification_documents"),
  ])
  if (fila.error || docs.error) return "erro"
  const doc = docs.data?.find((d) => d.document_id === id)
  const userId = doc?.user_id ?? membro
  const entrada = fila.data?.find((r) => r.user_id === userId)
  const nome = entrada?.display_name ?? (userId ? await nomeDe(client, userId) : null)
  const fatos: [string, string][] = []
  if (userId) fatos.push(["E-mail", await emailDa(client, userId)])
  if (entrada) {
    fatos.push(["Verificação", SITUACOES_DA_VERIFICACAO[entrada.status] ?? entrada.status])
    fatos.push(["Cadastro pedido em", quando(entrada.created_at)])
  }
  if (doc) {
    fatos.push(["Documento enviado em", quando(doc.uploaded_at)])
    fatos.push(["Prazo para decidir", quando(doc.expires_at)])
  }
  return {
    titulo: nome || (userId ? "Sem perfil ainda" : "Documento"),
    aberto: Boolean(doc),
    memberId: userId,
    fatos,
    links: doc
      ? [
          {
            rotulo: "Ver documento enviado",
            href: `/painel/documento/${id}`,
            externo: true,
            botao: true,
          },
        ]
      : [],
    avisos: doc
      ? [
          "Civil sem vínculo militar é recusado. Dependente é recusado e deve entrar pelo convite da família.",
        ]
      : [],
    acoes: doc
      ? {
          tipo: "document",
          podeRecusarCadastro:
            entrada?.status === "pending" || entrada?.status === "temporary_error",
        }
      : { tipo: "nenhuma" },
  }
}

async function verificacao(
  client: Cliente,
  userId: string,
): Promise<Parcial | "erro" | { irPara: string } | null> {
  const [fila, docs] = await Promise.all([
    client.rpc("list_verification_queue").eq("user_id", userId),
    client.rpc("list_verification_documents").eq("user_id", userId),
  ])
  if (fila.error || docs.error) return "erro"
  const entrada = fila.data?.find((r) => r.user_id === userId)
  const doc = docs.data?.find((d) => d.user_id === userId)
  if (doc) return { irPara: `/painel/document/${doc.document_id}?m=${userId}` }
  if (!entrada) return null
  const aberto = entrada.status === "pending" || entrada.status === "temporary_error"
  const nome = entrada.display_name ?? (await nomeDe(client, userId))
  return {
    titulo: nome || "Sem perfil ainda",
    aberto,
    memberId: userId,
    fatos: [
      ["E-mail", await emailDa(client, userId)],
      ["Verificação", SITUACOES_DA_VERIFICACAO[entrada.status] ?? entrada.status],
      ["Cadastro pedido em", quando(entrada.created_at)],
      ["Documento", "Nenhum esperando decisão"],
    ],
    avisos:
      entrada.status === "temporary_error"
        ? ["A consulta automática falhou. Se a pessoa enviar um documento, ele entra na fila."]
        : [],
    acoes: aberto ? { tipo: "verification" } : { tipo: "nenhuma" },
  }
}

async function ajuda(client: Cliente, operatorId: string, id: string) {
  const { data, error } = await client.rpc("operator_read_support_ticket", {
    p_operator_id: operatorId,
    p_ticket_id: id,
  })
  if (error) return "erro" as const
  const c = (
    data as
      | {
          topic: string
          body: string | null
          status: string
          created_at: string
          answered_at: string | null
          reply: string | null
          contact: string | null
          has_account: boolean
          user_id?: string | null
        }[]
      | null
  )?.[0]
  if (!c) return null
  const telefone = !c.has_account && c.contact !== null && !c.contact.includes("@")
  const apagado = c.body === null
  const aberto = c.status !== "answered" && !apagado
  const { data: linha } = await client
    .from("support_tickets")
    .select("user_id")
    .eq("id", id)
    .maybeSingle()
  const textos = c.body === null ? [] : [{ titulo: "Pedido", texto: c.body }]
  if (c.reply) textos.push({ titulo: "Resposta enviada", texto: c.reply })
  const fatos: [string, string][] = [["Recebido em", quando(c.created_at)]]
  if (c.answered_at) fatos.push(["Respondido em", quando(c.answered_at)])
  if (!c.has_account && c.contact) fatos.push([telefone ? "Telefone" : "E-mail", c.contact])
  return {
    titulo: rotuloDoAssuntoDeAjuda(c.topic),
    aberto,
    memberId: linha?.user_id ?? null,
    fatos,
    textos,
    avisos: [
      ...(apagado ? ["Dados apagados pelo prazo de guarda. Não dá mais para responder."] : []),
      ...(c.has_account
        ? [
            "Pessoa com conta: a resposta aparece nos avisos do app e sai por e-mail quando a conta tem endereço.",
          ]
        : []),
      ...(telefone && aberto
        ? ["A resposta não sai sozinha para telefone. Envie por fora antes de registrar."]
        : []),
    ],
    acoes: aberto ? ({ tipo: "support", telefone } as const) : ({ tipo: "nenhuma" } as const),
  } satisfies Parcial
}

async function denuncia(client: Cliente, id: string): Promise<Parcial | "erro" | null> {
  const { data: abertas, error } = await client.rpc("list_open_reports")
  if (error) return "erro"
  const aberta = abertas?.find((r) => r.id === id) ?? null
  const { data: linha, error: erroDaLinha } = aberta
    ? { data: null, error: null }
    : await client
        .from("reports")
        .select("id, target_type, target_id, reason, created_at, operator_note, resolved_at")
        .eq("id", id)
        .maybeSingle()
  if (erroDaLinha) return "erro"
  const r = aberta ?? linha
  if (!r) return null

  const alvo = (
    await resolveTargets(client, [{ target_type: r.target_type, target_id: r.target_id }])
  ).get(r.target_id)
  const tipo = ALVOS_DE_DENUNCIA[r.target_type] ?? r.target_type
  const fatos: [string, string][] = [
    ["Recebida em", quando(r.created_at)],
    ["Autor do conteúdo", alvo?.authorName ?? "sem perfil"],
  ]
  if (alvo?.communityName) fatos.push(["Comunidade", alvo.communityName])
  if (alvo?.contentCreatedAt) fatos.push(["Publicado em", quando(alvo.contentCreatedAt)])
  const avisos: string[] = []
  if (aberta) {
    if (aberta.report_category) {
      fatos.push(["Categoria", CATEGORY_LABELS[aberta.report_category] ?? aberta.report_category])
      if (aberta.report_category === "seguranca")
        avisos.push("Este relato oculta o negócio da listagem e da busca até a decisão.")
    }
    if (aberta.review_due_at)
      fatos.push(["Prazo de revisão", deadlineLabel(aberta.review_due_at, Date.now())])
    if (aberta.open_families_on_target !== null && aberta.report_category)
      fatos.push(["Famílias com relato aberto", familiesLabel(aberta.open_families_on_target)])
    if (aberta.open_reports_on_target > 1)
      avisos.push(`${aberta.open_reports_on_target} denúncias abertas sobre este conteúdo.`)
  } else if (linha) {
    if (linha.resolved_at) fatos.push(["Decidida em", quando(linha.resolved_at)])
    if (linha.operator_note) fatos.push(["Justificativa", linha.operator_note])
  }
  avisos.push("Quem denunciou não é identificado para o autor.")
  const feminino = /^(Publicação|Mensagem|Resposta|Nota|Ficha)/.test(tipo)
  return {
    titulo: `${tipo} ${feminino ? "denunciada" : "denunciado"}`,
    aberto: Boolean(aberta),
    memberId: alvo?.authorId ?? null,
    fatos: [...fatos, ...(alvo?.detalhes ?? []).map((d): [string, string] => ["Contexto", d])],
    textos: [
      {
        titulo: "Conteúdo denunciado",
        texto: alvo?.content ?? "O conteúdo não está disponível; pode já ter sido removido.",
      },
      { titulo: "Motivo da denúncia", texto: scrubReportReason(r.reason) },
    ],
    avisos,
    acoes: aberta
      ? { tipo: "report", nota: r.target_type === "provider_referral_note" }
      : { tipo: "nenhuma" },
  }
}

async function sugestao(client: Cliente, operatorId: string, id: string) {
  const { data, error } = await client.rpc("operator_read_provider_suggestion", {
    p_operator_id: operatorId,
    p_suggestion_id: id,
  })
  if (error) return "erro" as const
  const s = data?.[0]
  if (!s) return null
  const foto = s.photo_path
    ? await client.storage.from(BUCKET_FOTOS_DAS_SUGESTOES).createSignedUrl(s.photo_path, 60)
    : null
  return {
    titulo: s.display_name,
    aberto: true,
    fatos: [
      ["Cidade", `${s.city_name} · ${s.state_code}`],
      ["Bairro", s.neighborhood],
      ["Telefone", s.phone ?? "indisponível"],
    ],
    avisos: [
      ...(foto?.error ? ["Não foi possível abrir a foto agora."] : []),
      ...(s.similar_names.length > 0
        ? [`Nomes parecidos no mesmo bairro: ${s.similar_names.join(", ")}.`]
        : []),
      ...(s.phone ? [] : ["Sem telefone: não dá para publicar esta sugestão."]),
    ],
    foto: foto?.data?.signedUrl ?? null,
    acoes: {
      tipo: "business_suggestion",
      nome: s.display_name,
      categoria: s.category,
      bairro: s.neighborhood,
      telefone: s.phone,
    },
  } satisfies Parcial
}

async function negocio(client: Cliente, id: string): Promise<Parcial | "erro" | null> {
  const { data: p, error } = await client
    .from("provider_claim_or_removal_requests")
    .select(
      "id, action, status, provider_id, business_name, business_phone, requester_contact, note, created_at, provider_profiles(display_name, listing_source, owner_user_id, is_deleted)",
    )
    .eq("id", id)
    .maybeSingle()
  if (error) return "erro"
  if (!p) return null
  const ficha = p.provider_profiles
  const aberto = p.status === "open" || p.status === "verifying"
  const semConta = p.provider_id === null
  const podeRemover =
    p.action === "remove" &&
    ficha?.owner_user_id === null &&
    !ficha.is_deleted &&
    ["seed_whatsapp", "seed_directory", "member_suggestion"].includes(ficha.listing_source)
  const fatos: [string, string][] = [
    ["Pedido", p.action === "claim" ? "Assumir a ficha" : "Remover a ficha"],
    ["Recebido em", quando(p.created_at)],
    [
      "Situação",
      p.status === "open" ? "Aberto" : p.status === "verifying" ? "Em verificação" : "Encerrado",
    ],
  ]
  if (p.requester_contact) fatos.push(["Contato informado", p.requester_contact])
  if (p.business_phone) fatos.push(["Telefone", p.business_phone])
  const avisos: string[] = []
  if (semConta && aberto) {
    avisos.push("Pedido feito sem conta. Confirme pelo telefone antes de remover.")
    if (p.business_phone && /^\+?\d+$/.test(p.business_phone)) {
      const lista = await client
        .from("provider_profiles")
        .select("display_name, contact_phone, secondary_phone, owner_user_id")
        .eq("is_deleted", false)
        .or(`contact_phone.eq.${p.business_phone},secondary_phone.eq.${p.business_phone}`)
      avisos.push(
        lista.error
          ? "Não foi possível conferir as fichas deste telefone."
          : `Fichas com este telefone: ${
              lista.data
                ?.map(
                  (f) =>
                    `${f.display_name}${f.owner_user_id ? " (tem conta: não sai por aqui)" : ""}`,
                )
                .join(", ") || "nenhuma"
            }.`,
      )
    }
  }
  if (p.status === "open" && !podeRemover && !semConta)
    avisos.push("Confira a titularidade pelo canal de atendimento antes de decidir.")
  if (p.status === "verifying")
    avisos.push("Encerre só depois do atendimento pelo canal responsável.")
  const decisoes: ("remove" | "verify" | "close")[] = !aberto
    ? []
    : semConta
      ? ["remove", "close"]
      : [p.status === "verifying" ? "close" : podeRemover ? "remove" : "verify"]
  return {
    titulo: ficha?.display_name ?? p.business_name ?? "Negócio indisponível",
    aberto,
    fatos,
    textos: p.note ? [{ titulo: "Mensagem", texto: p.note }] : [],
    avisos,
    links: p.provider_id
      ? [{ rotulo: "Ver a ficha no app", href: `/app/negocio/${p.provider_id}`, externo: true }]
      : [],
    acoes: aberto ? { tipo: "business_request", decisoes } : { tipo: "nenhuma" },
  }
}

async function itemDoGuia(client: Cliente, id: string): Promise<Parcial | "erro" | null> {
  const { data: e, error } = await client
    .from("arrival_guide_entries")
    .select(
      "id, category, name, description, website_url, phone, source, confidence, status, submitted_by, created_at, review_note",
    )
    .eq("id", id)
    .maybeSingle()
  if (error) return "erro"
  if (!e) return null
  const fatos: [string, string][] = [
    ["Categoria", CATEGORIAS_DO_GUIA[e.category] ?? e.category],
    ["Origem", e.source === "ai" ? "Sugestão de IA" : "Manual"],
    ["Recebido em", quando(e.created_at)],
  ]
  if (e.confidence !== null) fatos.push(["Confiança", `${e.confidence}/100`])
  if (e.phone) fatos.push(["Telefone", e.phone])
  if (e.review_note) fatos.push(["Motivo da recusa", e.review_note])
  return {
    titulo: e.name,
    aberto: e.status === "pending",
    memberId: e.submitted_by,
    fatos,
    textos: [{ titulo: "Descrição", texto: e.description }],
    links:
      e.website_url && /^https?:\/\//i.test(e.website_url)
        ? [{ rotulo: e.website_url, href: e.website_url, externo: true }]
        : [],
    acoes: e.status === "pending" ? { tipo: "guide_entry" } : { tipo: "nenhuma" },
  }
}

async function correcao(client: Cliente, id: string): Promise<Parcial | "erro" | null> {
  try {
    const item = (await loadGuideCorrectionQueue(client)).find((c) => c.request.id === id)
    if (!item) return null
    const secao =
      item.request.sectionId !== null
        ? { titulo: item.sectionTitle ?? "", corpo: item.sectionBody ?? "" }
        : null
    return {
      titulo: item.articleTitle,
      aberto: true,
      memberId: item.request.requesterId,
      fatos: [
        ["Onde", item.sectionTitle ? `Seção: ${item.sectionTitle}` : "Todo o guia"],
        ["Sugerida por", item.requesterName],
        ["Recebida em", quando(item.request.createdAt)],
        ["Protocolo", item.request.id.slice(0, 8)],
      ],
      textos: [
        { titulo: "Sugestão", texto: item.request.description },
        ...(item.request.reference
          ? [{ titulo: "Referência", texto: item.request.reference }]
          : []),
      ],
      acoes: {
        tipo: "guide_correction",
        entryId: item.articleEntryId,
        secao,
        resumo: item.articleSummary ?? "",
      },
    }
  } catch {
    return "erro"
  }
}

export async function lerCaso(
  client: Cliente,
  operatorId: string,
  tipo: TipoDoCaso,
  id: string,
  membro: string | null = null,
): Promise<LeituraDoCaso> {
  if (!UUID_RE.test(id)) return "nao-encontrado"
  const dica = membro && UUID_RE.test(membro) ? membro : null
  const [parcial, historico] = await Promise.all([
    tipo === "document"
      ? documento(client, id, dica)
      : tipo === "verification"
        ? verificacao(client, id)
        : tipo === "support"
          ? ajuda(client, operatorId, id)
          : tipo === "report"
            ? denuncia(client, id)
            : tipo === "business_suggestion"
              ? sugestao(client, operatorId, id)
              : tipo === "business_request"
                ? negocio(client, id)
                : tipo === "guide_entry"
                  ? itemDoGuia(client, id)
                  : correcao(client, id),
    carregarHistorico([id]),
  ])
  if (parcial === "erro") return "erro"
  if (parcial && "irPara" in parcial) return parcial
  const eventos = historico.ok ? historico.data : null
  if (parcial === null || (tipo === "document" && !parcial.aberto && parcial.memberId === null)) {
    if (eventos === null) return "erro"
    if (eventos.length === 0) return "nao-encontrado"
    return {
      ...vazio,
      ...(parcial ?? {}),
      titulo: TIPOS[tipo],
      aberto: false,
      acoes: { tipo: "nenhuma" },
      historico: eventos,
    }
  }
  return { ...vazio, acoes: { tipo: "nenhuma" }, ...parcial, historico: eventos }
}
