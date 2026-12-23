/**
 * Teclas do casco do computador. A "/" foca a busca da tela; quem está
 * escrevendo num campo de texto continua escrevendo, e menu, folha ou diálogo
 * aberto fica com o teclado.
 */
export type TeclaDaBusca = Readonly<{
  key: string
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
  /** O foco está num campo de texto. */
  digitando?: boolean
  /** Há menu, folha ou diálogo aberto. */
  ocupado?: boolean
}>

export function teclaDeBusca(tecla: TeclaDaBusca): boolean {
  if (tecla.key !== "/") return false
  if (tecla.ctrlKey === true || tecla.metaKey === true || tecla.altKey === true) return false
  return tecla.digitando !== true && tecla.ocupado !== true
}

/** Seletor do que a "/" procura primeiro: campo real ou o atalho que abre a busca. */
export const SELETOR_DA_BUSCA =
  "[data-busca] input:not([disabled]), button[data-busca]:not([disabled]), [data-busca] button:not([disabled])"

export function elementoDaBusca(documento: Document): HTMLElement | null {
  return documento.querySelector<HTMLElement>(SELETOR_DA_BUSCA)
}

/** Campo de texto real para receber o foco; botão de atalho não conta (a "/" vai à Busca). */
export function campoDeBuscaFocavel(elemento: HTMLElement | null): HTMLInputElement | null {
  return elemento?.tagName === "INPUT" ? (elemento as HTMLInputElement) : null
}

export function estaDigitando(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof Element)) return false
  return alvo.closest("input, textarea, select, [contenteditable='true']") !== null
}

/** O que toma o teclado enquanto está aberto: folha, menu e diálogos (aviso ou visor). */
const SELETORES_OCUPADOS = "[data-folha], [role=menu], [role=dialog], [role=alertdialog]"

export function estaOcupado(documento: Document): boolean {
  return documento.querySelector(SELETORES_OCUPADOS) !== null
}
