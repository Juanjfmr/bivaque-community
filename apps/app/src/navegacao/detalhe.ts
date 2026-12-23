/** Detalhe ao lado da lista: campo de texto ou formulário com conteúdo segura Esc e setas. */

function campoTemMudanca(campo: Element): boolean {
  const tag = campo.tagName
  if (tag === "TEXTAREA") return (campo as HTMLTextAreaElement).value.trim() !== ""
  if (tag === "INPUT") {
    const entrada = campo as HTMLInputElement
    if (entrada.type === "hidden") return false
    if (entrada.type === "checkbox" || entrada.type === "radio") {
      return entrada.checked !== entrada.defaultChecked
    }
    if (entrada.type === "file") return (entrada.files?.length ?? 0) > 0
    return entrada.value.trim() !== ""
  }
  if (tag === "SELECT") {
    const selecao = campo as HTMLSelectElement
    for (let i = 0; i < selecao.options.length; i++) {
      const opcao = selecao.options[i]
      if (opcao !== undefined && opcao.selected !== opcao.defaultSelected) return true
    }
    return false
  }
  return (campo.textContent ?? "").trim() !== ""
}

export function temMudancaNoDetalhe(documento: Document): boolean {
  const campos = documento.querySelectorAll(
    "[data-detalhe] textarea, [data-detalhe] input, [data-detalhe] select, [data-detalhe] [contenteditable='true']",
  )
  for (const campo of campos) {
    if (campoTemMudanca(campo)) return true
  }
  return false
}
