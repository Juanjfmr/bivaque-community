import { describe, expect, it } from "vitest"
import { disposicaoPara, larguraEmRem } from "@/src/ds/disposicao"

describe("símbolo do Bivaque no topo do Explorar", () => {
  it("aparece com 17,5rem ou mais e some abaixo disso (positivo e negativo)", () => {
    expect(disposicaoPara(17.5).marcaNoTopo).toBe(true)
    expect(disposicaoPara(20).marcaNoTopo).toBe(true)
    expect(disposicaoPara(17.49).marcaNoTopo).toBe(false)
    expect(disposicaoPara(10).marcaNoTopo).toBe(false)
  })

  it("a 100% cabe em 320/375/390/768; a 200% só cabe de 17,5rem em diante", () => {
    for (const px of [320, 375, 390, 768]) {
      expect(disposicaoPara(larguraEmRem(px, 16)).marcaNoTopo, `${px} a 100%`).toBe(true)
    }
    for (const px of [320, 375, 390]) {
      expect(disposicaoPara(larguraEmRem(px, 32)).marcaNoTopo, `${px} a 200%`).toBe(false)
    }
    expect(disposicaoPara(larguraEmRem(768, 32)).marcaNoTopo).toBe(true)
  })

  it("fonte zero ou largura inválida esconde a marca (negativo)", () => {
    expect(disposicaoPara(larguraEmRem(320, 0)).marcaNoTopo).toBe(false)
    expect(disposicaoPara(Number.NaN).marcaNoTopo).toBe(false)
    expect(disposicaoPara(-20).marcaNoTopo).toBe(false)
  })
})
