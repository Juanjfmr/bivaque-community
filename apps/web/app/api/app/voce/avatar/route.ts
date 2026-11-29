import type { NextRequest, NextResponse } from "next/server"
import {
  conferirEscrita,
  exigirSessao,
  opcoesDoApp,
  responder,
} from "../../../../../lib/app-api/rota-do-app"
import { AVATAR_SIGNED_URL_EXPIRY_SECONDS } from "../../../../../lib/security/avatar-authz"
import { sanitizeImage } from "../../../../../lib/storage/sanitize-image"
import { createServerClient as createServiceClient } from "../../../../../lib/supabase/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// AVATAR-001 + CARTÃO-SERVIDOR-001: porta de avatar do app. O dono vem SEMPRE
// da sessão resolvida; um `user_id` de corpo ou URL nunca entra no caminho do
// storage. Bucket, policies e a rota pública de leitura de terceiros ficam
// intactos — aqui só se escreve no prefixo do próprio membro.
//
// A foto passa a ter UMA chave canônica (`avatar`), com o contentType no
// metadata do objeto. Antes existia uma chave por extensão: trocar JPG por PNG
// deixava as duas e a leitura podia assinar a antiga. A gravação nova vem
// primeiro; as extensões antigas só são removidas depois. Se o upload falha, a
// foto anterior continua intacta.

const AVATAR_BUCKET = "avatars"
const CHAVE_ATUAL = "avatar"
const MAX_BYTES = 5 * 1024 * 1024
// Mesmo molde de `/entry/document`: teto do corpo multipart com folga para o
// overhead do formulário; o teto do arquivo continua sendo `MAX_BYTES`.
const LIMITE_DO_CORPO = MAX_BYTES + 64 * 1024

const MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
}
const EXTENSOES = Object.values(MIME_EXT)

function indisponivel(request: NextRequest): NextResponse {
  return responder(request, { erro: "indisponivel" }, 503)
}

/**
 * Lê o corpo com teto mesmo sem `content-length` confiável: o cabeçalho é dica
 * do cliente, a contagem na leitura é a cerca. Nada é acumulado acima do teto.
 */
async function lerCorpoComTeto(
  request: NextRequest,
): Promise<{ ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; status: 413 | 400 }> {
  const corpo = request.body
  if (corpo === null) return { ok: true, bytes: new Uint8Array(0) }

  const leitor = corpo.getReader()
  const pedacos: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await leitor.read()
      if (done) break
      if (value === undefined) continue
      total += value.byteLength
      if (total > LIMITE_DO_CORPO) {
        await leitor.cancel()
        return { ok: false, status: 413 }
      }
      pedacos.push(value)
    }
  } catch {
    return { ok: false, status: 400 }
  } finally {
    leitor.releaseLock()
  }

  const bytes = new Uint8Array(total)
  let deslocamento = 0
  for (const pedaco of pedacos) {
    bytes.set(pedaco, deslocamento)
    deslocamento += pedaco.byteLength
  }
  return { ok: true, bytes }
}

function chaveAtualOuLegada(nome: string): boolean {
  return nome === CHAVE_ATUAL || EXTENSOES.some((ext) => nome === `${CHAVE_ATUAL}.${ext}`)
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const sessao = await exigirSessao(request)
  if (!sessao.ok) return sessao.resposta

  const userId = sessao.sessao.usuario.id
  try {
    const servico = createServiceClient()
    const { data: arquivos, error: listaError } = await servico.storage
      .from(AVATAR_BUCKET)
      .list(userId, { limit: 20 })
    if (listaError) return indisponivel(request)

    // A chave canônica vence sempre; extensões antigas só servem de leitura
    // legada, quando ainda não houve troca de formato.
    const nome =
      arquivos?.find((item) => item.name === CHAVE_ATUAL)?.name ??
      arquivos?.find((item) => EXTENSOES.some((ext) => item.name === `${CHAVE_ATUAL}.${ext}`))?.name
    if (nome === undefined) return responder(request, { temFoto: false, url: null }, 200)

    const { data: assinada, error: signError } = await servico.storage
      .from(AVATAR_BUCKET)
      .createSignedUrl(`${userId}/${nome}`, AVATAR_SIGNED_URL_EXPIRY_SECONDS)
    if (signError || !assinada?.signedUrl) return indisponivel(request)

    return responder(request, { temFoto: true, url: assinada.signedUrl }, 200)
  } catch {
    return indisponivel(request)
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const sessao = await exigirSessao(request)
  if (!sessao.ok) return sessao.resposta

  const porta = conferirEscrita(request, sessao.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403, sessao.sessao.cabecalhos)

  if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data")) {
    return responder(request, { erro: "avatar-invalido" }, 400, sessao.sessao.cabecalhos)
  }

  const declarado = Number(request.headers.get("content-length") ?? "")
  if (Number.isFinite(declarado) && declarado > LIMITE_DO_CORPO) {
    return responder(request, { erro: "grande-demais" }, 413, sessao.sessao.cabecalhos)
  }
  const corpo = await lerCorpoComTeto(request)
  if (!corpo.ok) {
    const erro = corpo.status === 413 ? "grande-demais" : "avatar-invalido"
    return responder(request, { erro }, corpo.status, sessao.sessao.cabecalhos)
  }

  let formulario: FormData
  try {
    formulario = await new Response(corpo.bytes, {
      headers: { "content-type": request.headers.get("content-type") ?? "" },
    }).formData()
  } catch {
    return responder(request, { erro: "avatar-invalido" }, 400, sessao.sessao.cabecalhos)
  }

  const arquivo = formulario.get("avatar")
  if (!(arquivo instanceof File) || arquivo.size === 0 || arquivo.size > MAX_BYTES) {
    return responder(request, { erro: "avatar-invalido" }, 400, sessao.sessao.cabecalhos)
  }
  if (MIME_EXT[arquivo.type] === undefined) {
    return responder(request, { erro: "avatar-invalido" }, 400, sessao.sessao.cabecalhos)
  }

  let buffer: Buffer
  try {
    buffer = await sanitizeImage(arquivo, MAX_BYTES)
  } catch {
    return responder(request, { erro: "avatar-invalido" }, 400, sessao.sessao.cabecalhos)
  }

  const userId = sessao.sessao.usuario.id
  try {
    const servico = createServiceClient()
    const storage = servico.storage.from(AVATAR_BUCKET)
    const { error } = await storage.upload(`${userId}/${CHAVE_ATUAL}`, buffer, {
      contentType: arquivo.type,
      upsert: true,
    })
    // Nada foi apagado antes: se o upload falha, a foto anterior permanece.
    if (error) return indisponivel(request)

    const { data: arquivos, error: listaError } = await storage.list(userId, { limit: 20 })
    if (listaError) return indisponivel(request)
    const antigas = (arquivos ?? [])
      .filter((item) => item.name !== CHAVE_ATUAL && chaveAtualOuLegada(item.name))
      .map((item) => `${userId}/${item.name}`)
    if (antigas.length > 0) {
      const { error: limpezaError } = await storage.remove(antigas)
      if (limpezaError) return indisponivel(request)
    }
    return responder(request, { ok: true }, 200, sessao.sessao.cabecalhos)
  } catch {
    return indisponivel(request)
  }
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const sessao = await exigirSessao(request)
  if (!sessao.ok) return sessao.resposta

  const porta = conferirEscrita(request, sessao.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403, sessao.sessao.cabecalhos)

  const userId = sessao.sessao.usuario.id
  try {
    const servico = createServiceClient()
    const storage = servico.storage.from(AVATAR_BUCKET)
    const { data: arquivos, error: listaError } = await storage.list(userId, { limit: 20 })
    if (listaError) return indisponivel(request)

    const caminhos = (arquivos ?? [])
      .filter((item) => chaveAtualOuLegada(item.name))
      .map((item) => `${userId}/${item.name}`)
    // Resposta uniforme: apagar quando não havia foto é sucesso idempotente.
    if (caminhos.length > 0) {
      const { error } = await storage.remove(caminhos)
      if (error) return indisponivel(request)
    }
    return responder(request, { ok: true }, 200, sessao.sessao.cabecalhos)
  } catch {
    return indisponivel(request)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
