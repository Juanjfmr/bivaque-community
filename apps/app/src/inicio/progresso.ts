const CHAVE_DISPENSA = "bivaque:comece-no-bivaque:dispensado"

export function progressoDoComeco(itens: {
  foto: boolean
  familia: boolean
  negocio: boolean
  avisos: boolean
  grupos: boolean
}) {
  return { itens, feitos: Object.values(itens).filter(Boolean).length }
}

export function dispensado(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(CHAVE_DISPENSA) === "sim"
  } catch {
    return false
  }
}

export function gravarDispensa(): void {
  try {
    window.localStorage.setItem(CHAVE_DISPENSA, "sim")
  } catch {
    // Aparelho sem armazenamento disponível: a dispensa vale apenas até recarregar.
  }
}
