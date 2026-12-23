/**
 * Retorno aceito depois da entrada (F01 R7): lista fechada comparada segmento
 * a segmento — o app (`/app/...`), os caminhos reais do painel do operador
 * (`apps/web/app/(admin)`), o convite familiar e o grupo. Host, `//`, barra
 * invertida, controle, credencial e caminho codificado são recusados.
 */

const PAINEL_EXATOS: ReadonlySet<string> = new Set([
  "admissions",
  "arrivals",
  "business-requests",
  "business-suggestions",
  "guide-queue",
  "operator-actions",
  "reports",
  "suspensions",
  "support-tickets",
])

const PAINEL_COM_ID: ReadonlySet<string> = new Set([
  "admissions",
  "business-suggestions",
  "reports",
  "support-tickets",
])

const SEGMENTO = /^[A-Za-z0-9_-]+$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CONVITE = /^[0-9a-f]{64}$/

function temControle(valor: string): boolean {
  for (let indice = 0; indice < valor.length; indice += 1) {
    const codigo = valor.charCodeAt(indice)
    if (codigo <= 0x1f || codigo === 0x7f) return true
  }
  return false
}

function painelValido(partes: readonly string[]): boolean {
  if (partes.length === 1) return PAINEL_EXATOS.has(partes[0] ?? "")
  if (partes.length === 2) {
    const [raiz, id] = partes
    return (
      raiz !== undefined &&
      id !== undefined &&
      PAINEL_COM_ID.has(raiz) &&
      id !== "document" &&
      SEGMENTO.test(id)
    )
  }
  return (
    partes.length === 3 &&
    partes[0] === "admissions" &&
    partes[1] === "document" &&
    SEGMENTO.test(partes[2] ?? "")
  )
}

export function retornoAceito(valor: string | null | undefined): string | null {
  if (typeof valor !== "string" || valor.length === 0) return null
  if (valor[0] !== "/" || valor.startsWith("//") || valor.includes("\\")) return null
  if (temControle(valor)) return null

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

  if (partes.length === 2 && partes[0] === "invite" && CONVITE.test(partes[1] ?? "")) {
    if (fimDoCaminho !== -1) return null
    return valor
  }
  if (partes.length === 2 && partes[0] === "groups" && UUID.test(partes[1] ?? "")) return valor
  if (painelValido(partes)) return valor
  return null
}
