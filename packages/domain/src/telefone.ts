// Regra única do telefone de provider_profiles: E.164 brasileiro, "+55" mais o
// número nacional sem o zero de discagem. Aceita o que já existe (com/sem +55,
// com máscara, 0800) e devolve null para vazio; valor não reconhecido é erro.
const ZERO_DE_DISCAGEM = /^0(\d{10,11})$/
// Mesma regra de private.phone_e164: DDD 11-99, celular com 9, fixo com 2-5 e 0800.
const CELULAR = /^[1-9]{2}9\d{8}$/
const FIXO = /^[1-9]{2}[2-5]\d{7}$/
const ZERO_800 = /^800\d{7}$/

/**
 * Normaliza um telefone brasileiro para E.164 (`+55` + nacional).
 *
 * - celular e fixo: `+55` + DDD + número (`(92) 98888-7777` → `+5592988887777`);
 * - 0800: `+55` + `800` + número (`0800 123 4567` → `+558001234567`).
 *
 * `null` e texto vazio devolvem `null`; qualquer outro formato lança erro.
 */
export function telefoneE164(valor: string | null | undefined): string | null {
  if (valor === null || valor === undefined) return null
  let digitos = valor.replace(/\D/g, "")
  if (digitos === "") {
    if (/\p{L}/u.test(valor)) throw new Error("Telefone inválido")
    return null
  }
  if (digitos.startsWith("55") && (digitos.length === 12 || digitos.length === 13)) {
    digitos = digitos.slice(2)
  }
  const semZero = ZERO_DE_DISCAGEM.exec(digitos)
  if (semZero !== null) digitos = semZero[1] ?? digitos
  if (!CELULAR.test(digitos) && !FIXO.test(digitos) && !ZERO_800.test(digitos))
    throw new Error("Telefone inválido")
  return `+55${digitos}`
}

/** `true` quando o valor (ou o vazio) é aceito pela regra. */
export function telefoneE164Valido(valor: string | null | undefined): boolean {
  try {
    telefoneE164(valor)
    return true
  } catch {
    return false
  }
}
