import { PROVIDER_CATEGORIES, type ProviderCategory, telefoneE164 } from "@bivaque/domain"

export const BUCKET_FOTOS_DAS_SUGESTOES = "provider-suggestion-photos"
export const MAX_FOTO_DA_SUGESTAO = 3 * 1024 * 1024
export const TAMANHO_PAGINA_SUGESTOES = 25

export type CampoDaSugestao = "nome" | "categoria" | "bairro" | "telefone"

export type CamposDaSugestao =
  | Readonly<{
      ok: true
      campos: {
        p_display_name: string
        p_category: ProviderCategory
        p_neighborhood: string
        p_phone: string
      }
    }>
  | Readonly<{ ok: false; campo: CampoDaSugestao; mensagem: string }>

function invalido(campo: CampoDaSugestao, mensagem: string): CamposDaSugestao {
  return { ok: false, campo, mensagem }
}

export function camposDaSugestao(form: FormData): CamposDaSugestao {
  const nome = form.get("nome")
  if (typeof nome !== "string" || nome.includes("\0")) {
    return invalido("nome", "Informe o nome do negócio, com 2 a 80 caracteres.")
  }
  const nomeLimpo = nome.trim()
  if ([...nomeLimpo].length < 2 || [...nomeLimpo].length > 80) {
    return invalido("nome", "Informe o nome do negócio, com 2 a 80 caracteres.")
  }

  const categoria = form.get("categoria")
  const categoriaValida = PROVIDER_CATEGORIES.find((opcao) => opcao === categoria)
  if (!categoriaValida) return invalido("categoria", "Escolha uma categoria válida.")

  const bairro = form.get("bairro")
  if (typeof bairro !== "string" || bairro.includes("\0")) {
    return invalido("bairro", "Informe o bairro, com 2 a 60 caracteres.")
  }
  const bairroLimpo = bairro.trim()
  if ([...bairroLimpo].length < 2 || [...bairroLimpo].length > 60) {
    return invalido("bairro", "Informe o bairro, com 2 a 60 caracteres.")
  }

  const telefone = form.get("telefone")
  let contato: string | null = null
  if (typeof telefone === "string" && telefone.length <= 40) {
    try {
      contato = telefoneE164(telefone)
    } catch {
      contato = null
    }
  }
  if (!contato) return invalido("telefone", "Informe um telefone válido.")

  return {
    ok: true,
    campos: {
      p_display_name: nomeLimpo,
      p_category: categoriaValida,
      p_neighborhood: bairroLimpo,
      p_phone: contato,
    },
  }
}
