import { readFileSync } from "node:fs"
import { join } from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { Icon } from "@/src/ds/componentes/Icon"

describe("Icon", () => {
  it("desenha em 0 0 960 960, porque o symbol já traz 0 -960 960 960", () => {
    const sprite = readFileSync(join(import.meta.dirname, "..", "src", "ds", "icones.svg"), "utf8")
    expect(sprite).toContain('id="search" viewBox="0 -960 960 960"')

    const saida = renderToStaticMarkup(createElement(Icon, { name: "search" }))
    expect(saida).toContain('viewBox="0 0 960 960"')
    expect(saida).not.toContain('viewBox="0 -960 960 960"')
    expect(saida).toContain('<use href="')
  })
})
