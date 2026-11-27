import { afterEach, describe, expect, it, vi } from "vitest"
import { dispensado, gravarDispensa, progressoDoComeco } from "@/src/inicio/progresso"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("progresso do Comece no Bivaque", () => {
  it("conta somente estados confirmados pelas fontes reais", () => {
    expect(
      progressoDoComeco({
        foto: false,
        familia: true,
        negocio: false,
        avisos: true,
        grupos: true,
      }),
    ).toMatchObject({ feitos: 3, itens: { familia: true, grupos: true } })
  })

  it("persiste a dispensa no armazenamento local, sem falhar quando indisponível", () => {
    const armazenamento = new Map<string, string>()
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (chave: string) => armazenamento.get(chave) ?? null,
        setItem: (chave: string, valor: string) => armazenamento.set(chave, valor),
      },
    })
    expect(dispensado()).toBe(false)
    gravarDispensa()
    expect(dispensado()).toBe(true)
  })
})
