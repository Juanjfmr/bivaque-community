import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const guia = readFileSync(join(import.meta.dirname, "../../../docs/GUIA-VISUAL.md"), "utf8")

describe("hierarquia visual do app", () => {
  it("limita o CTA primário e permite cor semântica", () => {
    expect(guia).toContain("no máximo 1 CTA primário visível por vez")
    expect(guia).toContain("`--success` verde está liberada")
    expect(guia).toContain("Cor semântica, ilustração ou calor visual não são CTAs")
  })
})
