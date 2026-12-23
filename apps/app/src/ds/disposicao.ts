import { useEffect, useMemo, useState } from "react"

/**
 * Quanto cabe na tela, em `rem` de verdade: o tamanho do texto escolhido pela
 * pessoa entra na conta. Com a letra maior, a mesma janela comporta menos
 * colunas — por isso as medidas são em `rem` e não em pixels.
 */
export const LIMITES = {
  coluna: 62.5,
  lista: 75,
  menu: 100,
  marca: 17.5,
} as const

export type Disposicao = Readonly<{
  /** 0: uma coluna; 1: lista e detalhe, menu sem nome ao lado; 2: menu largo. */
  nivel: 0 | 1 | 2
  umaColuna: boolean
  /** Largura da coluna da lista, em rem. */
  listaEmRem: 22.5 | 25.75
  menuEmRem: 6 | 15
  menuComNome: boolean
  /** O símbolo do Bivaque ao lado do nome da cidade só cabe com 17,5rem ou mais. */
  marcaNoTopo: boolean
}>

export function disposicaoPara(larguraEmRem: number): Disposicao {
  const largura = Number.isFinite(larguraEmRem) ? Math.max(0, larguraEmRem) : 0
  const nivel: 0 | 1 | 2 = largura < LIMITES.coluna ? 0 : largura < LIMITES.menu ? 1 : 2
  return {
    nivel,
    umaColuna: nivel === 0,
    listaEmRem: largura >= LIMITES.lista ? 25.75 : 22.5,
    menuEmRem: nivel === 2 ? 15 : 6,
    menuComNome: nivel === 2,
    marcaNoTopo: largura >= LIMITES.marca,
  }
}

/** A janela em `rem` do texto da pessoa: os dois medidos em pixels. */
export function larguraEmRem(larguraPx: number, fonteRaizPx: number): number {
  if (!Number.isFinite(larguraPx) || !Number.isFinite(fonteRaizPx) || fonteRaizPx <= 0) return 0
  return Math.max(0, larguraPx) / fonteRaizPx
}

export function classeDaLista(disposicao: Disposicao): string {
  return disposicao.listaEmRem === 25.75 ? "w-[25.75rem]" : "w-[22.5rem]"
}

/** No computador, curta abre no centro; longa (alta ou ajustável), ao lado. */
export function modoDaFolha({
  cheia,
  alta,
  ajustavel,
  noComputador,
}: {
  cheia?: boolean | undefined
  alta?: boolean | undefined
  ajustavel?: boolean | undefined
  noComputador?: "centro" | "lado" | undefined
}): "cheia" | "lado" | "centro" {
  if (noComputador !== undefined) return noComputador
  if (cheia === true) return "cheia"
  return alta === true || ajustavel === true ? "lado" : "centro"
}

export function lerLarguraEmRem(): number {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof getComputedStyle !== "function"
  ) {
    return 0
  }
  const fonte = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  return larguraEmRem(window.innerWidth, Number.isFinite(fonte) ? fonte : 16)
}

/**
 * Mede a tela e reage a redimensionar e a mudar o tamanho raiz do texto
 * (`html { font-size }` vem de preferência de acessibilidade e da prova).
 */
export function useDisposicao(): Disposicao {
  const [rem, setRem] = useState(lerLarguraEmRem)
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return
    const medir = () => setRem(lerLarguraEmRem())
    medir()
    window.addEventListener("resize", medir)
    window.addEventListener("orientationchange", medir)
    const observador = typeof MutationObserver === "function" ? new MutationObserver(medir) : null
    observador?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style", "class"],
    })
    if (document.body !== null) {
      observador?.observe(document.body, { attributes: true, attributeFilter: ["style", "class"] })
    }
    return () => {
      window.removeEventListener("resize", medir)
      window.removeEventListener("orientationchange", medir)
      observador?.disconnect()
    }
  }, [])
  return useMemo(() => disposicaoPara(rem), [rem])
}
