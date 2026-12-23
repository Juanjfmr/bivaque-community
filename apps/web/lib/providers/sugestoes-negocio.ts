import { PROVIDER_CATEGORIES, telefoneE164 } from "@bivaque/domain"

export const BUCKET_FOTOS_DAS_SUGESTOES = "provider-suggestion-photos"
export const MAX_FOTO_DA_SUGESTAO = 3 * 1024 * 1024
export const TAMANHO_PAGINA_SUGESTOES = 25

export function camposDaSugestao(form: FormData) {
  const nome = form.get("nome")
  const categoria = form.get("categoria")
  const bairro = form.get("bairro")
  const telefone = form.get("telefone")
  const categoriaValida = PROVIDER_CATEGORIES.find((opcao) => opcao === categoria)
  let contato: string | null = null
  try {
    if (typeof telefone === "string" && telefone.length <= 40) contato = telefoneE164(telefone)
  } catch {
    return null
  }
  if (
    typeof nome !== "string" ||
    nome.includes("\0") ||
    [...nome.trim()].length < 2 ||
    [...nome.trim()].length > 80 ||
    typeof bairro !== "string" ||
    bairro.includes("\0") ||
    [...bairro.trim()].length < 1 ||
    [...bairro.trim()].length > 100 ||
    !categoriaValida ||
    !contato
  ) {
    return null
  }
  return {
    p_display_name: nome.trim(),
    p_category: categoriaValida,
    p_neighborhood: bairro.trim(),
    p_phone: contato,
  }
}
