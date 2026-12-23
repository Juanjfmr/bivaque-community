import "server-only"

import { CODE_OF_CONDUCT_VERSION, CONSENT_VERSION } from "@bivaque/domain"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "supabase/database.generated"
import { log } from "../logger"
import { sanitizeImage } from "../storage/sanitize-image"
import { createServerClient as createServiceClient } from "../supabase/server"
import { readDocumentPaths, readDocumentStatus } from "./document-status"

/**
 * O núcleo do envio do documento de identidade (LAN-F01).
 *
 * A regra vive em UM lugar só, chamado pelo caminho antigo da web (a Server
 * Action `uploadVerificationDocumentAction`) e pelo caminho novo do app
 * (`POST /api/app/entry/document`). O que cada caminho decide sozinho é apenas
 * a sessão: o id do dono chega aqui já resolvido no servidor, nunca do corpo do
 * pedido. Daqui para baixo é tudo o que os dois caminhos têm de idêntico —
 * consentimento, vínculo, limite de 10 MB, MIME, assinatura do PDF, sanitize da
 * imagem, varredura de órfãos, upload no bucket e registro pela RPC canônica
 * (envio ou troca), com as mesmas mensagens e os mesmos logs sem dado pessoal.
 */

const DOCUMENT_BUCKET = "verification-documents"
const MAX_BYTES = 10 * 1024 * 1024
const ORPHAN_MIN_AGE_MS = 60 * 60 * 1000
const REMOVAL_ATTEMPTS = 2
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"])

// SEC-AUD-001: o MIME vem do cliente. A exceção byte a byte do PDF só pode ser
// aplicada quando os bytes começam com `%PDF-` no offset 0; verificar a
// assinatura digital ou o emissor exigiria um parser caro que o ADR não pede.
// A versão anterior varria os primeiros 1 KiB, então um JPEG com GPS e
// `%PDF-1.7` num comentário passava como PDF e era guardado sem limpeza. A
// assinatura de imagem nos primeiros bytes também é recusada, mesmo que o texto
// PDF apareça depois dela.
const IMAGE_SIGNATURES: Array<{ label: string; matches: (bytes: Buffer) => boolean }> = [
  {
    label: "jpeg",
    matches: (bytes) =>
      bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  {
    label: "png",
    matches: (bytes) =>
      bytes.length >= 8 &&
      bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    label: "webp",
    matches: (bytes) =>
      bytes.length >= 12 &&
      bytes.toString("latin1", 0, 4) === "RIFF" &&
      bytes.toString("latin1", 8, 12) === "WEBP",
  },
  {
    label: "gif",
    matches: (bytes) => bytes.length >= 4 && bytes.toString("latin1", 0, 4) === "GIF8",
  },
]

function hasPdfHeader(bytes: Uint8Array): boolean {
  return Buffer.from(bytes.subarray(0, 5)).toString("latin1") === "%PDF-"
}

function hasImageSignature(bytes: Uint8Array): boolean {
  const head = Buffer.from(bytes.subarray(0, 12))
  return IMAGE_SIGNATURES.some((signature) => signature.matches(head))
}

export type UploadVerificationDocumentResult = { ok: true } | { ok: false; error: string }

/**
 * As recusas que a pessoa precisa LER (formato, tamanho, PDF inválido, aceite,
 * vínculo). Elas voltam com a mensagem fixa e o app as mostra como estão.
 *
 * A rota do app precisa separar 400 de 503 sem olhar para mensagem de banco ou
 * Storage — que nunca é devolvida — e sem uma segunda cópia das frases: por
 * isso a classificação mora aqui, junto das mensagens. Falha de infraestrutura
 * (upload/RPC) fica de fora do conjunto e vira 503 com resposta genérica.
 */
const RECUSA_FAMILIA =
  "Seu acesso vem do convite da família. Quem convidou é que confirma o segundo nível."

const RECUSAS_DE_VALIDACAO = new Set<string>([
  RECUSA_FAMILIA,
  "O aceite da entrada ainda não foi registrado.",
  "Sua entrada já está concluída.",
  "O arquivo deve ter até 10 MB.",
  "Formato inválido. Envie um PDF, JPEG ou PNG.",
  "O arquivo não é um PDF válido. Envie um PDF, JPEG ou PNG.",
  "Não foi possível ler a imagem. Envie um JPEG ou PNG válido de até 10 MB.",
])

export function ehRecusaDeValidacao(error: string): boolean {
  return RECUSAS_DE_VALIDACAO.has(error)
}

async function sweepOrphanedUploads(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const referenced = await readDocumentPaths(supabase, userId)
  if (referenced === null) return

  const referencedNames = new Set(referenced.map((path) => path.split("/").pop()))

  const { data: objects, error } = await supabase.storage
    .from(DOCUMENT_BUCKET)
    .list(userId, { limit: 100 })

  if (error || !objects) return

  const cutoff = Date.now() - ORPHAN_MIN_AGE_MS
  const orphans = objects
    .filter((object) => {
      if (referencedNames.has(object.name)) return false
      const createdAt = object.created_at ? Date.parse(object.created_at) : Number.NaN
      return Number.isFinite(createdAt) && createdAt < cutoff
    })
    .map((object) => `${userId}/${object.name}`)

  if (orphans.length > 0) {
    await supabase.storage.from(DOCUMENT_BUCKET).remove(orphans)
  }
}

// A remoção do arquivo substituído é tentada duas vezes antes de desistir: a
// falha do Storage costuma ser transitória, e uma segunda chamada resolve a
// maior parte dos casos. Nada aqui desfaz o envio — o contrato é o documento
// novo já registrado.
async function removeSupersededDocument(
  supabase: SupabaseClient<Database>,
  path: string,
): Promise<boolean> {
  for (let attempt = 0; attempt < REMOVAL_ATTEMPTS; attempt += 1) {
    const { error } = await supabase.storage.from(DOCUMENT_BUCKET).remove([path])
    if (!error) return true
  }
  return false
}

export async function uploadVerificationDocument({
  userId,
  file,
}: {
  userId: string
  file: File
}): Promise<UploadVerificationDocumentResult> {
  const supabase = createServiceClient()

  const { data: hasAcceptedConsent } = await supabase.rpc("has_accepted_consent", {
    p_user_id: userId,
    p_consent_version: CONSENT_VERSION,
    p_code_of_conduct_version: CODE_OF_CONDUCT_VERSION,
  })

  if (!hasAcceptedConsent) {
    return { ok: false, error: "O aceite da entrada ainda não foi registrado." }
  }

  const nivel = await supabase.rpc("read_access_level", { p_user_id: userId })
  if (nivel.error || ![0, 1, 2].includes(nivel.data)) {
    return {
      ok: false,
      error: "Não foi possível verificar sua confirmação agora. Tente novamente.",
    }
  }
  if (nivel.data === 2) return { ok: false, error: "Sua entrada já está concluída." }

  if (file.size === 0 || file.size > MAX_BYTES) {
    return { ok: false, error: "O arquivo deve ter até 10 MB." }
  }
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return { ok: false, error: "Formato inválido. Envie um PDF, JPEG ou PNG." }
  }

  let buffer: Uint8Array
  try {
    if (file.type === "application/pdf") {
      const original = new Uint8Array(await file.arrayBuffer())
      if (hasImageSignature(original) || !hasPdfHeader(original)) {
        return {
          ok: false,
          error: "O arquivo não é um PDF válido. Envie um PDF, JPEG ou PNG.",
        }
      }
      buffer = original
    } else {
      buffer = await sanitizeImage(file, MAX_BYTES)
    }
  } catch {
    return {
      ok: false,
      error: "Não foi possível ler a imagem. Envie um JPEG ou PNG válido de até 10 MB.",
    }
  }

  await sweepOrphanedUploads(supabase, userId)
  const { randomUUID } = await import("node:crypto")
  const storageObjectPath = `${userId}/${randomUUID()}`

  const { error: uploadError } = await supabase.storage
    .from(DOCUMENT_BUCKET)
    .upload(storageObjectPath, buffer, {
      contentType: file.type,
      upsert: false,
    })

  if (uploadError) {
    log.error("verification document upload failed", { user_id: userId })
    return { ok: false, error: "Não foi possível enviar o arquivo agora. Tente novamente." }
  }

  // Com um documento já em análise, o envio é uma troca: a tabela admite uma
  // única análise pendente por pessoa (índice único), e a função de troca
  // substitui a linha em vez de falhar com 23505. Sem documento em análise, é o
  // envio normal. A validação de tipo e tamanho, o bucket e as policies são os
  // mesmos nos dois caminhos; o que muda é a função que registra.
  const currentDocument = await readDocumentStatus(supabase, userId)
  const isReplacement = currentDocument.situation === "in_review"

  let failed = false
  let errorCode: string | undefined
  let errorMessage: string | undefined
  let supersededPath: string | null = null

  if (isReplacement) {
    const { data, error } = await supabase.rpc("replace_verification_document", {
      p_user_id: userId,
      p_storage_object_path: storageObjectPath,
      p_mime_type: file.type,
    })
    failed = error !== null
    errorCode = error?.code
    errorMessage = error?.message
    supersededPath = data?.[0]?.replaced_storage_object_path ?? null
  } else {
    const { error } = await supabase.rpc("submit_verification_document", {
      p_user_id: userId,
      p_storage_object_path: storageObjectPath,
      p_mime_type: file.type,
    })
    failed = error !== null
    errorCode = error?.code
    errorMessage = error?.message
  }

  if (failed) {
    await supabase.storage.from(DOCUMENT_BUCKET).remove([storageObjectPath])
    log.error("verification document submission failed", {
      user_id: userId,
      code: errorCode,
    })

    if (errorCode === "22023" && errorMessage === "family account") {
      return {
        ok: false,
        error: RECUSA_FAMILIA,
      }
    }
    if (errorCode === "23505") {
      return { ok: false, error: "Já existe um documento em análise. Aguarde a decisão." }
    }
    return { ok: false, error: "Não foi possível registrar o envio agora. Tente novamente." }
  }

  // O arquivo substituído sai do bucket na hora: a linha dele já foi removida
  // pelo banco, e a varredura de órfãos só alcança objetos com mais de uma hora
  // e só roda no próximo envio da mesma pessoa. Sem a fila, um caminho órfão
  // ficaria no bucket para sempre, porque nenhuma varredura agendada olha para
  // objetos sem linha — o cron diário de TTL apenas marca a linha como purgada.
  // Por isso a fila nasce na MESMA transação da troca: o caminho já está em
  // private.verification_document_removals antes desta função rodar. Aqui só
  // falta fechar o ciclo — quando o objeto sai do bucket, a linha da fila é
  // apagada; quando a remoção falha, a linha fica para o processador da fila
  // (VERIF-REMOVAL-WORKER). Nada disso desfaz o envio: o contrato é o documento
  // novo já registrado.
  if (supersededPath !== null && supersededPath !== storageObjectPath) {
    const removed = await removeSupersededDocument(supabase, supersededPath)

    if (!removed) {
      log.warn("superseded verification document left in the removal queue", { user_id: userId })
    } else {
      const { error: completionError } = await supabase.rpc(
        "complete_verification_document_removal",
        { p_storage_object_path: supersededPath },
      )

      if (completionError) {
        log.warn("superseded verification document removal not closed in the queue", {
          user_id: userId,
        })
      }
    }
  }

  return { ok: true }
}
