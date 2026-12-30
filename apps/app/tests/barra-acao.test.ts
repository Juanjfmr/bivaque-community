import { describe, expect, it } from "vitest"
import { alturaDaAcao } from "@/src/ds"

describe("espaço que a barra de ação ocupa embaixo", () => {
  it("colada no pé da tela conta a própria altura; no fluxo, conta também a folga", () => {
    expect(alturaDaAcao(660, 740, 740)).toBe(80)
    expect(alturaDaAcao(680, 760, 800)).toBe(120)
  })

  it("longe do pé ou fora da tela não empurra o aviso (negativo)", () => {
    expect(alturaDaAcao(300, 380, 800)).toBe(0)
    expect(alturaDaAcao(900, 980, 800)).toBe(0)
  })
})
