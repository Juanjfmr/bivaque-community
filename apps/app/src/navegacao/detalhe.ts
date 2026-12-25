/** Detalhe ao lado da lista: campo de texto ou formulário com mudança real segura Esc e setas. */

/**
 * O valor inicial de cada campo observado. O React controlado atualiza o
 * `defaultValue` do DOM a cada digitação, então a referência de "sem mudança"
 * fica aqui, registrada ao focar e antes da primeira tecla.
 */
const iniciais = new WeakMap<Element, string>()

function assinaturaDoCampo(campo: Element): string | null {
  const tag = campo.tagName
  if (tag === "TEXTAREA") return (campo as HTMLTextAreaElement).value
  if (tag === "INPUT") {
    const entrada = campo as HTMLInputElement
    if (entrada.type === "hidden") return null
    if (entrada.type === "checkbox" || entrada.type === "radio") return entrada.checked ? "1" : "0"
    if (entrada.type === "file") return String(entrada.files?.length ?? 0)
    return entrada.value
  }
  if (tag === "SELECT") {
    const selecao = campo as HTMLSelectElement
    let assinatura = ""
    for (let i = 0; i < selecao.options.length; i++) {
      assinatura += selecao.options[i]?.selected === true ? "1" : "0"
    }
    return assinatura
  }
  return campo.textContent ?? ""
}

/** Guarda o valor atual do campo como inicial, uma única vez. */
export function registrarValorInicial(campo: Element): void {
  if (iniciais.has(campo)) return
  const assinatura = assinaturaDoCampo(campo)
  if (assinatura !== null) iniciais.set(campo, assinatura)
}

function campoTemMudanca(campo: Element): boolean {
  const tag = campo.tagName
  if (tag === "TEXTAREA") {
    const area = campo as HTMLTextAreaElement
    const inicial = iniciais.get(campo) ?? area.defaultValue ?? ""
    return area.value.trim() !== inicial.trim()
  }
  if (tag === "INPUT") {
    const entrada = campo as HTMLInputElement
    if (entrada.type === "hidden") return false
    if (entrada.type === "checkbox" || entrada.type === "radio") {
      const inicial = iniciais.get(campo)
      if (inicial !== undefined) return (entrada.checked ? "1" : "0") !== inicial
      return entrada.checked !== entrada.defaultChecked
    }
    if (entrada.type === "file") return (entrada.files?.length ?? 0) > 0
    const inicial = iniciais.get(campo) ?? entrada.defaultValue ?? ""
    return entrada.value.trim() !== inicial.trim()
  }
  if (tag === "SELECT") {
    const selecao = campo as HTMLSelectElement
    const inicial = iniciais.get(campo)
    if (inicial !== undefined) {
      let atual = ""
      for (let i = 0; i < selecao.options.length; i++) {
        atual += selecao.options[i]?.selected === true ? "1" : "0"
      }
      return atual !== inicial
    }
    for (let i = 0; i < selecao.options.length; i++) {
      const opcao = selecao.options[i]
      if (opcao !== undefined && opcao.selected !== opcao.defaultSelected) return true
    }
    return false
  }
  const inicial = iniciais.get(campo) ?? ""
  return (campo.textContent ?? "").trim() !== inicial.trim()
}

/** Rascunho persistido em cache (compositor da conversa) não segura as teclas da lista. */
const MARCA_DE_RASCUNHO_PERSISTIDO = "data-rascunho-persistido"

export function temMudancaNoDetalhe(documento: Document): boolean {
  // Só conta o que difere do valor inicial: campo preenchido igual ao perfil
  // carregado ou à resposta aberta não é mudança.
  const campos = documento.querySelectorAll(
    "[data-detalhe] textarea, [data-detalhe] input, [data-detalhe] select, [data-detalhe] [contenteditable='true']",
  )
  for (const campo of campos) {
    if (
      typeof campo.hasAttribute === "function" &&
      campo.hasAttribute(MARCA_DE_RASCUNHO_PERSISTIDO)
    ) {
      continue
    }
    if (campoTemMudanca(campo)) return true
  }
  return false
}
