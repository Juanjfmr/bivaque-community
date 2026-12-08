import { createHmac } from "node:crypto"
import { mkdir, rm } from "node:fs/promises"
import { join } from "node:path"
import { request } from "@playwright/test"

export function totp(secret: Buffer, time = Date.now(), digits = 6): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(time / 30000)))
  const hash = createHmac("sha1", secret).update(counter).digest()
  const offset = hash.readUInt8(hash.length - 1) & 15
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits).padStart(digits, "0")
}

function decodeBase32(value: string): Buffer {
  let bits = 0
  let accumulator = 0
  const bytes: number[] = []
  for (const char of value.toUpperCase().replace(/=+$/, "")) {
    const n = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(char)
    if (n < 0) throw new Error("Segredo TOTP inválido")
    accumulator = (accumulator << 5) | n
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((accumulator >>> bits) & 255)
    }
  }
  return Buffer.from(bytes)
}

export interface OperatorSession {
  access_token: string
  refresh_token: string
  expires_at: number
  expires_in: number
  token_type: string
  user: { id: string }
}

export async function operadorMfa(options: {
  url: string
  anonKey: string
  serviceKey: string
  id: string
  email: string
  password: string
}): Promise<OperatorSession> {
  const { url, anonKey, serviceKey, id, email, password } = options
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw new Error("MFA exige Supabase local")
  const dir = join(process.cwd(), "test-results")
  const lock = join(dir, `operador-mfa-${id}.lock`)
  await mkdir(dir, { recursive: true })
  const deadline = Date.now() + 120000
  while (true) {
    try {
      await mkdir(lock)
      break
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST" || Date.now() > deadline) throw error
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }
  try {
    const api = await request.newContext()
    try {
      const admin = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
      const root = `${url}/auth/v1`
      const factors = await api.get(`${root}/admin/users/${id}/factors`, { headers: admin })
      if (!factors.ok()) throw new Error(`Listagem de fatores falhou: ${factors.status()}`)
      for (const factor of (await factors.json()) as { id: string }[]) {
        const deleted = await api.delete(`${root}/admin/users/${id}/factors/${factor.id}`, {
          headers: admin,
        })
        if (!deleted.ok()) throw new Error(`Remoção de fator falhou: ${deleted.status()}`)
      }
      const grant = await api.post(`${root}/token?grant_type=password`, {
        headers: { apikey: anonKey },
        data: { email, password },
      })
      if (!grant.ok()) throw new Error(`Login de operador falhou: ${grant.status()}`)
      const initial = (await grant.json()) as OperatorSession
      const headers = { apikey: anonKey, Authorization: `Bearer ${initial.access_token}` }
      const enrolled = await api.post(`${root}/factors`, { headers, data: { factor_type: "totp" } })
      if (!enrolled.ok()) throw new Error(`Cadastro MFA falhou: ${enrolled.status()}`)
      const factor = (await enrolled.json()) as { id: string; totp: { secret: string } }
      const challenge = await api.post(`${root}/factors/${factor.id}/challenge`, {
        headers,
        data: {},
      })
      if (!challenge.ok()) throw new Error(`Desafio MFA falhou: ${challenge.status()}`)
      const { id: challengeId } = (await challenge.json()) as { id: string }
      const verified = await api.post(`${root}/factors/${factor.id}/verify`, {
        headers,
        data: { challenge_id: challengeId, code: totp(decodeBase32(factor.totp.secret)) },
      })
      if (!verified.ok()) throw new Error(`Verificação MFA falhou: ${verified.status()}`)
      const session = (await verified.json()) as OperatorSession
      return {
        ...session,
        expires_at: Math.floor(Date.now() / 1000) + session.expires_in,
        user: initial.user,
      }
    } finally {
      await api.dispose()
    }
  } finally {
    await rm(lock, { recursive: true, force: true })
  }
}
