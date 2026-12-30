import type { RascunhoDaPergunta } from "./formulario"

/**
 * O rascunho do perguntar fica neste aparelho, separado por conta: a chave leva
 * o escopo da conta, então outra conta no mesmo aparelho não lê o que foi escrito.
 */

export const RASCUNHO_VAZIO: RascunhoDaPergunta = { titulo: "", texto: "", topico: "" }

type OuvinteDoRascunho = () => void
const ouvintesPorEscopo = new Map<string, Set<OuvinteDoRascunho>>()

function avisarApagamento(escopo: string): void {
  for (const ouvinte of ouvintesPorEscopo.get(escopo) ?? []) ouvinte()
}

/** A instância montada acompanha o rascunho do aparelho e é avisada quando ele é apagado. */
export function acompanharApagamentoDoRascunhoPerguntar(
  escopo: string,
  aoApagar: OuvinteDoRascunho,
): () => void {
  const ouvintes = ouvintesPorEscopo.get(escopo) ?? new Set<OuvinteDoRascunho>()
  ouvintes.add(aoApagar)
  ouvintesPorEscopo.set(escopo, ouvintes)
  return () => {
    ouvintes.delete(aoApagar)
    if (ouvintes.size === 0) ouvintesPorEscopo.delete(escopo)
  }
}

function chaveDe(escopo: string): string {
  return `bivaque:perguntar:${escopo}`
}

function padrao(): Storage | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function lerRascunhoPerguntar(
  escopo: string,
  armazenamento: Storage | null = padrao(),
): RascunhoDaPergunta {
  if (armazenamento === null) return RASCUNHO_VAZIO
  try {
    const bruto: unknown = JSON.parse(armazenamento.getItem(chaveDe(escopo)) ?? "null")
    if (bruto === null || typeof bruto !== "object" || Array.isArray(bruto)) return RASCUNHO_VAZIO
    const salvo = bruto as Record<string, unknown>
    return {
      titulo: typeof salvo["titulo"] === "string" ? salvo["titulo"] : "",
      texto: typeof salvo["texto"] === "string" ? salvo["texto"] : "",
      topico: typeof salvo["topico"] === "string" ? salvo["topico"] : "",
    }
  } catch {
    return RASCUNHO_VAZIO
  }
}

function removerRascunhoPerguntar(escopo: string, armazenamento: Storage | null): void {
  if (armazenamento === null) return
  try {
    armazenamento.removeItem(chaveDe(escopo))
  } catch {
    /* A pergunta já foi publicada. */
  }
}

export function guardarRascunhoPerguntar(
  escopo: string,
  rascunho: RascunhoDaPergunta,
  armazenamento: Storage | null = padrao(),
): void {
  if (rascunho.titulo === "" && rascunho.texto === "") {
    // Guardar os campos vazios é só o registro automático do formulário: remove
    // sem avisar a instância montada, que assim mantém o assunto escolhido.
    removerRascunhoPerguntar(escopo, armazenamento)
    return
  }
  if (armazenamento === null) return
  try {
    armazenamento.setItem(
      chaveDe(escopo),
      JSON.stringify({ titulo: rascunho.titulo, texto: rascunho.texto, topico: rascunho.topico }),
    )
  } catch {
    /* Aparelho sem espaço: o texto em memória continua. */
  }
}

export function apagarRascunhoPerguntar(
  escopo: string,
  armazenamento: Storage | null = padrao(),
  enviado?: RascunhoDaPergunta,
): void {
  if (enviado !== undefined) {
    const atual = lerRascunhoPerguntar(escopo, armazenamento)
    if (
      atual.titulo !== enviado.titulo ||
      atual.texto !== enviado.texto ||
      atual.topico !== enviado.topico
    ) {
      return
    }
  }
  removerRascunhoPerguntar(escopo, armazenamento)
  avisarApagamento(escopo)
}

/** Outra tela já traz o título pronto; quem tem rascunho continua de onde parou. */
export function sugerirTituloDaPergunta(escopo: string, titulo: string): void {
  const rascunho = lerRascunhoPerguntar(escopo)
  if (rascunho.titulo !== "" || rascunho.texto !== "") return
  guardarRascunhoPerguntar(escopo, { ...rascunho, titulo })
}
