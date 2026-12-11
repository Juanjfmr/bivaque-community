import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// PORT-002 (lote 4 da entrada): os componentes da casca da entrada. A prova de
// markup do símbolo e dos adaptadores vive em entry-material-adapters.test.ts
// (renderToStaticMarkup); aqui a varredura de fonte mira as decisões que quebram
// em silêncio: o texto do passo, o `role` do erro e a marca da casca.
const ENTRY_DIR = join(process.cwd(), "apps", "web", "app", "components", "entry")
const source = (name: string) => readFileSync(join(ENTRY_DIR, name), "utf8")

describe("indicador de passo", () => {
  const steps = source("entry-steps.tsx")

  it("escreve Passo N de 3 com o rótulo do passo", () => {
    expect(steps).toContain("const TOTAL = 3")
    expect(steps).toContain("`Passo ${step} de ${TOTAL} · ${label}`")
  })

  it("preenche só as barras cumpridas e diz o passo ao leitor de tela", () => {
    expect(steps).toContain('role="img"')
    expect(steps).toContain("aria-label={`Passo ${step} de ${TOTAL}`}")
    expect(steps).toContain("step >= 1")
    expect(steps).toContain("step >= 2")
    expect(steps).toContain("step >= 3")
    expect(steps.match(/<i /g)?.length).toBe(3)
  })
})

describe("área de erro", () => {
  const error = source("entry-error.tsx")

  it("existe sempre e anuncia a mensagem", () => {
    expect(error).toContain('role="alert"')
    expect(error).toContain('className="en-err"')
    expect(error).toContain("{children}")
  })
})

describe("casca da entrada", () => {
  const shell = source("entry-shell.tsx")

  it("tem o nome da marca e o voltar opcional, em HTML semântico", () => {
    expect(shell).toContain('<span className="en-brand">Bivaque</span>')
    expect(shell).toContain('aria-label="Voltar"')
    expect(shell).toContain("backHref ?")
    expect(shell).toContain("<header")
  })
})
