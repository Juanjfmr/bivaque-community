/* Copia um texto. Dentro de um quadro a área de transferência pode estar barrada: tenta o caminho antigo. */
export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    const el = document.createElement("textarea")
    el.value = texto
    el.style.cssText = "position:fixed;opacity:0"
    document.body.append(el)
    el.select()
    const foi = document.execCommand("copy")
    el.remove()
    return foi
  }
}
