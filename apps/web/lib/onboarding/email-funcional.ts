import { createHmac, randomInt } from "node:crypto"
import { normalizarIp, segredoDoLimitador } from "../app-api/entrada-limite"

export function emailFuncional(valor: unknown): { email: string; aceito: boolean } | null {
  if (typeof valor !== "string") return null
  const texto = valor.trim()
  if (!/^[\x21-\x7e]+$/.test(texto)) return null
  const email = texto.toLowerCase()
  if (email.length > 254 || !/^[\x21-\x7e]+$/.test(email)) return null
  const partes = email.split("@")
  if (partes.length !== 2) return null
  const [local, dominio] = partes
  if (
    !local ||
    local.length > 64 ||
    !dominio ||
    !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(local) ||
    !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(dominio) ||
    dominio.split(".").some((p) => p.length > 63 || p.startsWith("-") || p.endsWith("-")) ||
    local.split("+")[0] === ""
  )
    return null
  return {
    email,
    aceito: ["fab.mil.br", "eb.mil.br", "marinha.mil.br"].some(
      (d) => dominio === d || dominio.endsWith(`.${d}`),
    ),
  }
}

function hmac(valor: string): string {
  const segredo = segredoDoLimitador()
  if (segredo === null) throw new Error("limiter unavailable")
  return createHmac("sha256", segredo).update(valor).digest("hex")
}
export function hashEmail(email: string): string {
  const [local = "", dominio = ""] = email.split("@")
  return hmac(`work-email:${local.split("+")[0]}@${dominio}`)
}
export function hashCodigo(userId: string, codigo: string): string {
  return hmac(`work-code:${userId}:${codigo}`)
}
export function hashIp(ip: string): string {
  return hmac(`work-ip:${normalizarIp(ip)}`)
}
export function gerarCodigo(): string {
  return String(randomInt(0, 1000000)).padStart(6, "0")
}
export async function enviarEmail(
  email: string,
  codigo: string,
  tomado: boolean,
): Promise<boolean> {
  const chave = process.env["RESEND_API_KEY"]
  const from = process.env["RESEND_FROM_EMAIL"]
  if (!chave || !from) return false
  try {
    const resposta = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Seu código do Bivaque",
        text: tomado
          ? "Este e-mail já confirmou uma conta no Bivaque. Ignore esta mensagem se não foi você."
          : `Seu código é ${codigo}. Ele vale 10 minutos. Ignore esta mensagem se não foi você.`,
      }),
      signal: AbortSignal.timeout(10000),
    })
    return resposta.ok
  } catch {
    return false
  }
}
