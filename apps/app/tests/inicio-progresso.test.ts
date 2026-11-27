import { readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { dispensado, gravarDispensa, progressoDoComeco } from "@/src/inicio/progresso"

const raiz = join(import.meta.dirname, "..")
const cartao = readFileSync(join(raiz, "src", "inicio", "ComeceNoBivaque.tsx"), "utf8")

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("progresso do Comece no Bivaque", () => {
  it("conta somente estados confirmados pelas fontes reais", () => {
    expect(
      progressoDoComeco({
        foto: false,
        familia: false,
        negocio: true,
        avisos: true,
        grupos: true,
      }),
    ).toMatchObject({
      feitos: 3,
      itens: { foto: false, familia: false, negocio: true, avisos: true, grupos: true },
    })
  })

  it("não pinta 5 de 5 quando foto e família não têm fonte comprovada", () => {
    const progresso = progressoDoComeco({
      foto: false,
      familia: false,
      negocio: true,
      avisos: true,
      grupos: true,
    })
    expect(progresso.feitos).toBe(3)
    expect(progresso.feitos).toBeLessThan(5)
  })

  it("avisos vêm das preferências gravadas, não de avisos não lidos", () => {
    expect(cartao).toContain("lerPreferenciasDeAviso")
    expect(cartao).toContain("preferencias.channels.some")
    expect(cartao).not.toContain("naoLidos")
  })

  it("convite pendente sozinho não vira vínculo familiar", () => {
    expect(cartao).not.toContain("lerFamilia")
    expect(cartao).toContain("familia: false")
  })

  it("foto sem fonte nem ação de edição não é contada como feita", () => {
    expect(cartao).toContain("foto: false")
    expect(cartao).toContain("voce")
  })

  it("recarrega as fontes ao voltar para a Início", () => {
    expect(cartao).toContain("setRodada")
    expect(cartao).toContain("}, [rodada])")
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
