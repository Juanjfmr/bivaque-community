import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { CenaRua, luzDaHora } from "@/src/ds/componentes/CenaRua"

describe("CenaRua", () => {
  it("escolhe a luz pela hora local do aparelho", () => {
    expect(luzDaHora(new Date(2026, 0, 1, 3, 0))).toBe("noite")
    expect(luzDaHora(new Date(2026, 0, 1, 6, 0))).toBe("cedo")
    expect(luzDaHora(new Date(2026, 0, 1, 12, 0))).toBe("dia")
    expect(luzDaHora(new Date(2026, 0, 1, 18, 0))).toBe("cedo")
    expect(luzDaHora(new Date(2026, 0, 1, 21, 0))).toBe("noite")
  })

  it("é decorativa para leitor de tela e carrega só a foto da luz atual", () => {
    const saida = renderToStaticMarkup(createElement(CenaRua, { luz: "dia", viva: false }))
    expect(saida).toContain('aria-hidden="true"')
    expect(saida).toContain('data-luz="dia"')
    expect(saida).toContain('alt=""')
    expect(saida.match(/<img/g)).toHaveLength(1)
    expect(saida).toContain("rua-dia")
    expect(saida).not.toContain("rua-cedo")
    expect(saida).not.toContain("rua-noite")
    expect(saida).not.toContain("http")
    expect(saida).not.toContain("from-cena")
    expect(saida).not.toContain("bv-petala")
  })

  it("põe o gradiente escuro nas luzes cedo e noite", () => {
    for (const luz of ["cedo", "noite"] as const) {
      const saida = renderToStaticMarkup(createElement(CenaRua, { luz, viva: false }))
      expect(saida).toContain(`rua-${luz}`)
      expect(saida).toContain("from-cena")
    }
  })

  it("viva desenha as pétalas da cena", () => {
    const saida = renderToStaticMarkup(createElement(CenaRua, { luz: "noite", viva: true }))
    expect(saida).toContain('data-luz="noite"')
    expect(saida).toContain("bv-petala")
  })
})
