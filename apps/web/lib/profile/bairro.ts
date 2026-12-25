/** O mesmo limite do CHECK `profiles_neighborhood_length`. */
const TAMANHO_MAXIMO = 80
/** Cinco números ou mais é CEP ou documento: a regra de `private.is_cep_like`. */
const NUMERO_LONGO = /\d(?:[\d.\s-]*\d){4}/

/** O bairro limpo, ou `null` quando o valor não pode ser guardado como bairro. */
export function normalizarBairro(valor: unknown): string | null {
  if (typeof valor !== "string") return null
  const bairro = valor.trim().replace(/\s+/g, " ")
  return bairro === "" || bairro.length > TAMANHO_MAXIMO || NUMERO_LONGO.test(bairro)
    ? null
    : bairro
}
