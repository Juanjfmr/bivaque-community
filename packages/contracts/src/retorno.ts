/**
 * Retorno aceito depois da entrada (F01 R7): lista fechada comparada segmento
 * a segmento — o app (`/app/...`), os caminhos reais do painel do operador
 * (`apps/web/app/(admin)`) e o grupo. Host, `//`, barra invertida, controle,
 * credencial, espaço na ponta e caminho codificado são recusados. O documento de
 * admissão fica fora: a rota exige o segundo fator, que a sessão nova não tem.
 */

/** Segundo segmento de um endereço com id: a ficha ou o tipo do caso. */
const PAINEL_AREAS: ReadonlySet<string> = new Set([
  "membros",
  "document",
  "verification",
  "support",
  "report",
  "business_suggestion",
  "business_request",
  "guide_entry",
  "guide_correction",
])

const SEGMENTO = /^[A-Za-z0-9_-]+$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function temControle(valor: string): boolean {
  for (let indice = 0; indice < valor.length; indice += 1) {
    const codigo = valor.charCodeAt(indice)
    if (codigo <= 0x1f || codigo === 0x7f) return true
  }
  return false
}

/** `/painel`, `/painel/membros[/<id>]` e `/painel/<tipo>/<id>`. O documento fica de fora. */
function painelValido(partes: readonly string[]): boolean {
  const [raiz, area, id] = partes
  if (raiz !== "painel" || partes.length > 3) return false
  if (partes.length === 1) return true
  if (partes.length === 2) return area === "membros"
  return PAINEL_AREAS.has(area ?? "") && SEGMENTO.test(id ?? "")
}

export function retornoAceito(valor: string | null | undefined): string | null {
  if (typeof valor !== "string" || valor.length === 0) return null
  if (valor[0] !== "/" || valor.startsWith("//") || valor.includes("\\")) return null
  if (temControle(valor) || valor.trim() !== valor) return null

  const fimDoCaminho = valor.search(/[?#]/)
  const caminho = fimDoCaminho === -1 ? valor : valor.slice(0, fimDoCaminho)
  if (caminho.includes("%") || caminho.includes("@") || caminho.includes("//")) return null
  if (
    caminho
      .split("/")
      .slice(1)
      .some((parte) => parte === "." || parte === "..")
  )
    return null

  if (caminho.startsWith("/app/")) return valor

  const partes = caminho.slice(1).split("/")
  if (partes.some((parte) => parte === "" || parte === "." || parte === "..")) return null

  if (partes.length === 2 && partes[0] === "groups" && UUID.test(partes[1] ?? "")) return valor
  if (painelValido(partes)) return valor
  return null
}
