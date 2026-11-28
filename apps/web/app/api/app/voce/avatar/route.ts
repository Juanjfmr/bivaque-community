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

// AVATAR-001 / AVATAR-FOTO-APP: restaura a porta de upload que existia antes de
// 076396aa, agora pela porta de sessão do app. O dono da foto vem SEMPRE da
// sessão resolvida — um `user_id` de corpo ou URL nunca entra no caminho do
// storage. O bucket `avatars`, as policies e a rota pública de leitura de
// terceiros (`/api/avatar/[userId]`) ficam intactos; aqui só se mexe no prefixo
// do próprio membro, com o cliente de serviço autorizado no código.

const AVATAR_BUCKET = "avatars"
const MAX_BYTES = 5 * 1024 * 1024

const MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
}

const EXTENSOES = Object.values(MIME_EXT)

function indisponivel(request: NextRequest): NextResponse {
  return responder(request, { erro: "indisponivel" }, 503)
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const sessao = await exigirSessao(request)
  if (!sessao.ok) return sessao.resposta

  const userId = sessao.sessao.usuario.id
  try {
    const servico = createServiceClient()
    const { data: arquivos, error: listaError } = await servico.storage
      .from(AVATAR_BUCKET)
      .list(userId, { limit: 10 })
    if (listaError) return indisponivel(request)

    const arquivo = arquivos?.find((item) => item.name.startsWith("avatar."))
    if (!arquivo) return responder(request, { temFoto: false, url: null }, 200)

    const { data: assinada, error: signError } = await servico.storage
      .from(AVATAR_BUCKET)
      .createSignedUrl(`${userId}/${arquivo.name}`, AVATAR_SIGNED_URL_EXPIRY_SECONDS)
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

  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    return responder(request, { erro: "avatar-invalido" }, 400, sessao.sessao.cabecalhos)
  }

  let arquivo: FormDataEntryValue | null
  try {
    arquivo = (await request.formData()).get("avatar")
  } catch {
    return responder(request, { erro: "avatar-invalido" }, 400, sessao.sessao.cabecalhos)
  }
  if (!(arquivo instanceof File) || arquivo.size === 0 || arquivo.size > MAX_BYTES) {
    return responder(request, { erro: "avatar-invalido" }, 400, sessao.sessao.cabecalhos)
  }
  const extensao = MIME_EXT[arquivo.type]
  if (extensao === undefined) {
    return responder(request, { erro: "avatar-invalido" }, 400, sessao.sessao.cabecalhos)
  }

  let buffer: Buffer
  try {
    buffer = await sanitizeImage(arquivo, MAX_BYTES)
  } catch {
    return responder(request, { erro: "avatar-invalido" }, 400, sessao.sessao.cabecalhos)
  }

  try {
    const servico = createServiceClient()
    const userId = sessao.sessao.usuario.id
    const { error } = await servico.storage
      .from(AVATAR_BUCKET)
      .upload(`${userId}/avatar.${extensao}`, buffer, {
        contentType: arquivo.type,
        upsert: true,
      })
    if (error) return indisponivel(request)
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
    const { data: arquivos, error: listaError } = await servico.storage
      .from(AVATAR_BUCKET)
      .list(userId, { limit: 10 })
    if (listaError) return indisponivel(request)

    const caminhos = (arquivos ?? [])
      .filter((item) => EXTENSOES.some((ext) => item.name === `avatar.${ext}`))
      .map((item) => `${userId}/${item.name}`)
    // Resposta uniforme: apagar quando não havia foto é sucesso idempotente.
    if (caminhos.length > 0) {
      const { error } = await servico.storage.from(AVATAR_BUCKET).remove(caminhos)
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
