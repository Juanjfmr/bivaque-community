/**
 * As buscas recentes da tela de busca (estado de primeira entrada do parecer
 * cego de 12/11).
 *
 * Só existe registro real: a lista nasce do termo que a pessoa enviou da tela
 * inicial ou escolheu aqui, e é guardada no próprio aparelho. Sem registro, a
 * tela não mostra a seção — nunca uma sugestão de "recente" que ninguém fez.
 *
 * O armazenamento é passado por parâmetro para o teste provar leitura, escrita,
 * limite, repetição e aparelho sem `localStorage` (modo privado). O escopo da
 * conta entra na chave: a conta nova do mesmo aparelho não lê as buscas da
 * anterior.
 */

const CHAVE = "bivaque:buscas-recentes"

/** O que a tela mostra: cinco é o que cabe sem empurrar o que existe na cidade. */
export const LIMITE_DE_RECENTES = 5

function padrao(): Storage | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function chaveDe(escopo: string): string {
  return escopo === "" ? CHAVE : `${CHAVE}:${escopo}`
}

function mesmoTermo(a: string, b: string): boolean {
  return a.localeCompare(b, "pt-BR", { sensitivity: "base" }) === 0
}

/** Do mais recente para o mais antigo; lixo no armazenamento vira lista vazia. */
export function lerRecentes(armazenamento: Storage | null = padrao(), escopo = ""): string[] {
  if (armazenamento === null) return []
  try {
    const bruto: unknown = JSON.parse(armazenamento.getItem(chaveDe(escopo)) ?? "[]")
    if (!Array.isArray(bruto)) return []
    return bruto
      .filter((termo): termo is string => typeof termo === "string" && termo.trim() !== "")
      .slice(0, LIMITE_DE_RECENTES)
  } catch {
    return []
  }
}

function gravar(armazenamento: Storage | null, escopo: string, termos: readonly string[]): void {
  if (armazenamento === null) return
  try {
    armazenamento.setItem(chaveDe(escopo), JSON.stringify(termos))
  } catch {
    // Aparelho sem espaço (ou sem permissão) não perde a busca: só não lembra.
  }
}

/** Grava o termo no topo, sem repetir e sem passar do limite. */
export function registrarRecente(
  termo: string,
  armazenamento: Storage | null = padrao(),
  escopo = "",
): string[] {
  const limpo = termo.trim()
  if (limpo === "" || armazenamento === null) return lerRecentes(armazenamento, escopo)
  const proximos = [
    limpo,
    ...lerRecentes(armazenamento, escopo).filter((antigo) => !mesmoTermo(antigo, limpo)),
  ].slice(0, LIMITE_DE_RECENTES)
  gravar(armazenamento, escopo, proximos)
  return proximos
}

/** Apaga um termo dos recentes; devolve a lista que ficou. */
export function apagarRecente(
  termo: string,
  armazenamento: Storage | null = padrao(),
  escopo = "",
): string[] {
  const limpo = termo.trim()
  const restantes = lerRecentes(armazenamento, escopo).filter(
    (antigo) => !mesmoTermo(antigo, limpo),
  )
  gravar(armazenamento, escopo, restantes)
  return restantes
}

/** Apaga todos os recentes da conta neste aparelho. */
export function limparRecentes(armazenamento: Storage | null = padrao(), escopo = ""): void {
  if (armazenamento === null) return
  try {
    armazenamento.removeItem(chaveDe(escopo))
  } catch {
    // Sem armazenamento não há o que limpar.
  }
}
