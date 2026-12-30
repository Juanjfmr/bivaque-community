import type { NovoAviso } from "@/src/ds"

const SITE = "https://www.bivaque.app/app"

/** O texto que sai do app leva só o conteúdo e o link: nunca o nome de quem publicou. */
export function textoComLink(titulo: string, caminho: string): string {
  return `${titulo.trim()}\n${SITE}${caminho}`
}

/** Abre o compartilhar do aparelho; sem ele, copia. Desistir no meio não é erro. */
export async function compartilharTexto(
  titulo: string,
  texto: string,
  avisar: (aviso: NovoAviso) => void,
): Promise<void> {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: titulo, text: texto })
      return
    } catch (erro) {
      if (erro instanceof DOMException && erro.name === "AbortError") return
    }
  }
  try {
    await navigator.clipboard.writeText(texto)
    avisar({ texto: "Copiado. Cole na conversa." })
  } catch {
    avisar({ texto: `Copie e cole na conversa: ${texto}`, tipo: "erro" })
  }
}
