import { normalizarEmailDeEnvio } from "@bivaque/contracts/ajuda"
import type { ChannelAdapter, OutboxChannel, OutboxMessage } from "@bivaque/domain"
import { adaptadorPush, pushDesligado } from "../push/adaptador"
import { montarEmailDoResumo } from "../resumo/conteudo"

function unavailableAdapter(channel: OutboxChannel): ChannelAdapter {
  return {
    async send() {
      return {
        ok: false,
        error: `${channel} adapter is not configured`,
      }
    },
  }
}

// --- Resend email adapter -------------------------------------------------
//
// The D1 worker only marks a row `sent` when a real provider accepted it.
// Without RESEND_API_KEY the email channel stays unavailable and rows keep
// retrying — that is the honest behaviour (no pretend provider, no silent
// drop). With the key set, every due row is rendered from its `type` and
// delivered through the Resend HTTP API. RESEND_FROM_EMAIL is the verified
// sender; without it delivery fails loudly instead of inventing a sender.

interface RenderedEmail {
  subject: string
  text: string
}

// Endereço público do app, para links dentro do e-mail.
function siteOrigin(): string {
  const configuredOrigin = process.env["NEXT_PUBLIC_SITE_URL"]?.replace(/\/$/, "")
  const vercelHost = process.env["VERCEL_URL"]?.replace(/^https?:\/\//, "").replace(/\/$/, "")
  return configuredOrigin ?? (vercelHost ? `https://${vercelHost}` : "http://127.0.0.1:3000")
}

// Convite de comunidade: a vila sai pelo redesenho da Comunidade (ADR-20261024 §3.4)
// e `/invite/<token>` agora é 307 para `/app/comunidade` (TROCA-003). E-mails já
// enviados seguem chegando a um destino válido; o tipo some com a saída da vila no banco.
const CAMINHO_DO_CONVITE_DE_COMUNIDADE = "/invite/"

// O token é credencial: só entra no link se for exatamente o que o aceite lê
// (`Buffer.from(token, "hex")`). Qualquer outra forma, o e-mail fica no aviso
// de sempre em vez de prometer um link que a página não consegue abrir.
function tokenDoConvite(valor: unknown): string | null {
  if (typeof valor !== "string") return null
  const token = valor.trim()
  return /^[0-9a-f]{64}$/.test(token) ? token : null
}

// Convite de evento: a tela é `/evento/<id>` no app, e o id é o UUID da linha.
const CAMINHO_DO_EVENTO = "/app/evento/"

function idDoEvento(valor: unknown): string | null {
  if (typeof valor !== "string") return null
  const id = valor.trim()
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id) ? id : null
}

export function renderEmail(message: OutboxMessage): RenderedEmail {
  const payload = message.payload
  switch (message.type) {
    // Aviso ao dono do painel: genérico de propósito, sem nenhum dado pessoal.
    case "operator_notice":
      return {
        subject: "Bivaque: há item novo no painel",
        text: `Chegou algo novo para o operador decidir. Abra ${siteOrigin()}/painel`,
      }
    case "city_digest":
      return montarEmailDoResumo(payload, siteOrigin())
    case "verification_decision":
      return payload["status"] === "approved"
        ? {
            subject: "Sua verificação foi aprovada",
            text:
              "Sua verificação foi aprovada e você já faz parte da comunidade. " +
              "Acesse o Bivaque para começar.",
          }
        : payload["status"] === "rejected" && payload["still_verified"] === true
          ? {
              subject: "Seu documento não foi aceito",
              text: "Seu documento não foi aceito. Seu acesso atual continua e você pode enviar outro documento.",
            }
          : {
              subject: "Sua verificação não foi aprovada",
              text:
                "Infelizmente sua verificação não foi aprovada. " +
                "Quem é dependente entra pelo convite enviado pelo militar da família. " +
                "Você pode entrar em contato pelo e-mail de suporte para mais informações.",
            }
    case "verification_resolved":
      return {
        subject: "Atualização sobre sua verificação",
        text:
          "Sua verificação não pôde ser concluída automaticamente. " +
          "Entre em contato pelo e-mail de suporte para mais informações.",
      }
    case "event_reminder":
      return {
        subject: `Lembrete: ${typeof payload["title"] === "string" ? payload["title"] : "evento"}`,
        text: `Não esqueça do evento ${typeof payload["title"] === "string" ? payload["title"] : "que você confirmou"} — ele acontece em breve.`,
      }
    case "recommendation_reply":
      return {
        subject: "Você recebeu uma resposta",
        text: "Sua indicação recebeu uma resposta. Acesse o Bivaque para conferir.",
      }
    case "indications_digest": {
      // ADR-20260925-aviso-de-pedido: um e-mail por dia, só para quem ligou.
      const city = typeof payload["city_name"] === "string" ? payload["city_name"] : "sua cidade"
      const count = typeof payload["open_count"] === "number" ? payload["open_count"] : 0
      const titles = Array.isArray(payload["titles"])
        ? payload["titles"].filter((title): title is string => typeof title === "string")
        : []
      const subject =
        count === 1
          ? `1 pedido de indicação esperando resposta em ${city}`
          : `${count} pedidos de indicação esperando resposta em ${city}`
      return {
        subject,
        text: [
          `Gente de ${city} está pedindo ajuda e ainda ninguém respondeu:`,
          "",
          ...titles.map((title) => `• ${title}`),
          "",
          `Se você conhece alguém, responda em ${siteOrigin()}/app/comunidade`,
          "",
          "Você recebe este resumo porque ligou os pedidos de indicação por e-mail. Para parar, desligue em Você > Avisos.",
        ].join("\n"),
      }
    }
    case "community_invite": {
      const origin = siteOrigin()
      const token = tokenDoConvite(payload["invite_token"])

      if (token === null) {
        // Enfileirado sem o token (convite que não é link de membro): o corpo
        // continua sendo o aviso de sempre, sem link torto.
        return {
          subject: "Você recebeu um convite de comunidade",
          text: "Você foi convidado para uma comunidade. Acesse o Bivaque para aceitar.",
        }
      }

      return {
        subject: "Você recebeu um convite de comunidade",
        text: [
          "Alguém te convidou para entrar numa comunidade do Bivaque.",
          "",
          `Abra ${origin}${CAMINHO_DO_CONVITE_DE_COMUNIDADE}${token} para aceitar.`,
          "",
          "O link vale 7 dias e só pode ser usado uma vez. Quem aceitar ainda passa pela",
          "aprovação de quem cuida da comunidade. O convite vale para o seu e-mail:",
          "entre com este mesmo endereço.",
        ].join("\n"),
      }
    }
    case "family_invite": {
      // O código vai no corpo e no link (ADR-20261022-entrada-do-prototipo,
      // item 2). O mesmo convite continua valendo pelo link antigo, que agora
      // chega junto. O código em claro existe só nesta mensagem: o banco
      // guarda o hash (20261023120000).
      const rawCode = typeof payload["invite_code"] === "string" ? payload["invite_code"] : ""
      const code = rawCode.replace(/[^A-Za-z0-9]/g, "").toUpperCase()
      const origin = siteOrigin()

      if (code.length === 0) {
        // Convite emitido antes desta mudança: sem código, o e-mail continua
        // sendo o aviso de sempre em vez de prometer um código vazio.
        return {
          subject: "Você recebeu um convite",
          text: "Alguém da sua família te convidou para a comunidade. Acesse o Bivaque para aceitar.",
        }
      }

      return {
        subject: "Você recebeu um convite",
        text: [
          "Alguém da sua família te convidou para entrar no Bivaque.",
          "",
          `Seu código é ${code}. Ele vale 7 dias e só pode ser usado uma vez.`,
          "",
          `Abra ${origin}/app/entrar?convite=${code} ou entre em ${origin}/app/entrar e digite o código.`,
          "",
          "O convite vale só para este e-mail: entre com este mesmo endereço.",
        ].join("\n"),
      }
    }
    case "provider_invite": {
      const path =
        typeof payload["invite_path"] === "string" &&
        payload["invite_path"].startsWith("/prestador-convite/")
          ? payload["invite_path"]
          : "/"
      const origin = siteOrigin()
      return {
        subject: "Você recebeu um convite para oferecer seus serviços",
        text:
          "Uma comunidade do Bivaque indicou você como prestador. " +
          `Confirme seu e-mail e aceite o convite em ${origin}${path}`,
      }
    }
    case "event_invite": {
      const origin = siteOrigin()
      const eventId = idDoEvento(payload["event_id"])

      if (eventId === null) {
        // Sem o id do evento não há destino: o corpo fica no aviso de sempre em
        // vez de mandar a pessoa para a agenda sem saber de qual evento se trata.
        return {
          subject: "Você recebeu um convite de evento",
          text: "Você foi convidado para um evento. Acesse o Bivaque para responder.",
        }
      }

      const eventTitle = typeof payload["event_title"] === "string" ? payload["event_title"] : ""
      const title = eventTitle.trim()
      return {
        subject: title === "" ? "Você recebeu um convite de evento" : `Convite: ${title}`,
        text: [
          title === ""
            ? "Você foi convidado para um evento no Bivaque."
            : `Você foi convidado para o evento ${title}.`,
          "",
          `Abra ${origin}${CAMINHO_DO_EVENTO}${eventId} para confirmar ou recusar presença.`,
        ].join("\n"),
      }
    }
    case "support_answered": {
      // ADR-20261022-fundacao-dados (DATA-002): a resposta do chamado chega por
      // e-mail. Quem tem conta recebe o caminho de Meus chamados; quem não tem
      // conta só a resposta e como pedir ajuda de novo pelo app.
      const reply = typeof payload["reply"] === "string" ? payload["reply"] : ""
      if (payload["has_account"] === false) {
        return {
          subject: "Respondemos o seu chamado",
          text: [
            "A equipe do Bivaque respondeu o seu chamado:",
            "",
            reply,
            "",
            "Se precisar de mais alguma coisa, peça ajuda de novo pelo app.",
          ].join("\n"),
        }
      }
      return {
        subject: "Respondemos o seu chamado",
        text: [
          "A equipe do Bivaque respondeu o seu chamado:",
          "",
          reply,
          "",
          `A resposta também fica em Meus chamados: ${siteOrigin()}/ajuda`,
          "",
          "Se precisar de mais alguma coisa, abra um chamado novo pela Ajuda.",
        ].join("\n"),
      }
    }
    default:
      return {
        subject: "Atualização do Bivaque",
        text: "Você tem uma atualização na sua comunidade. Acesse o Bivaque.",
      }
  }
}

function resendAdapter(): ChannelAdapter {
  return {
    async send(message: OutboxMessage) {
      // O banco não conhece o endereço do dono: a linha chega com o marcador `operator`.
      const recipient =
        message.type === "operator_notice"
          ? (process.env["OPERATOR_NOTICE_EMAIL"] ?? "")
          : message.recipient
      if (message.type === "operator_notice" && !recipient) {
        return { ok: false, error: "OPERATOR_NOTICE_EMAIL missing" }
      }
      if (normalizarEmailDeEnvio(recipient) === null) {
        return { ok: false, error: "invalid email recipient" }
      }
      const apiKey = process.env["RESEND_API_KEY"]
      const from = process.env["RESEND_FROM_EMAIL"]
      if (!apiKey) {
        return { ok: false, error: "email adapter is not configured (RESEND_API_KEY missing)" }
      }
      if (!from) {
        return { ok: false, error: "email adapter is not configured (RESEND_FROM_EMAIL missing)" }
      }

      let rendered: RenderedEmail
      try {
        rendered = renderEmail(message)
      } catch {
        return { ok: false, error: "invalid email payload" }
      }
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [recipient],
          subject: rendered.subject,
          text: rendered.text,
        }),
      })

      if (!response.ok) {
        return { ok: false, error: `resend delivery failed (${response.status})` }
      }

      return { ok: true }
    },
  }
}

export function createChannelAdapters(): Record<OutboxChannel, ChannelAdapter> {
  // Um canal so desde 18/09/2026. O 'whatsapp' saiu junto com o valor do enum:
  // era unavailableAdapter desde sempre — declarar um canal que o adaptador
  // recusa era a ambiguidade que mantinha o card aberto.
  //
  // O push (RUN-188) fica desligado, sem erro, quando as chaves VAPID não estão
  // no ambiente: o aviso não é retentado e o produto não promete o que não tem.
  return {
    email: process.env["RESEND_API_KEY"] ? resendAdapter() : unavailableAdapter("email"),
    push: adaptadorPush() ?? pushDesligado(),
  }
}
