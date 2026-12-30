import { readFileSync } from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { mudarAtendimento } from "@/lib/dados/negocios"
import { diaISO, erroDaVolta, FORMAS, MODOS, statusDaPausa } from "@/src/negocios/atendimento"

/** Lê a lista fechada do servidor sem importar o módulo (o app não compila o código dele). */
function listaDoServidor(nome: string): string[] {
  const fonte = readFileSync(
    new URL("../../web/lib/providers/app-atendimento.ts", import.meta.url),
    "utf8",
  )
  const corpo = new RegExp(`${nome} = \\[([^\\]]+)\\]`).exec(fonte)?.[1] ?? ""
  return [...corpo.matchAll(/"([a-z_]+)"/g)].map((achado) => achado[1] ?? "")
}

afterEach(() => vi.unstubAllGlobals())

describe("como atende, pagamento e pausa", () => {
  it("o app conhece os mesmos códigos do servidor, na mesma ordem", () => {
    expect(MODOS.map((modo) => modo.id)).toEqual(listaDoServidor("MODOS_DE_ATENDIMENTO"))
    expect(FORMAS.map((forma) => forma.id)).toEqual(listaDoServidor("FORMAS_DE_PAGAMENTO"))
  })

  it("a volta vai de amanhã até 180 dias, contando pelo dia do aparelho", () => {
    const agora = new Date(2026, 11, 31, 23, 30)
    expect(diaISO(1, agora)).toBe("2027-01-01")
    expect(erroDaVolta("2027-01-01", agora)).toBeNull()
    expect(erroDaVolta(diaISO(180, agora), agora)).toBeNull()
    for (const fora of ["", "2026-12-31", diaISO(181, agora)]) {
      expect(erroDaVolta(fora, agora), fora).not.toBeNull()
    }
  })

  it("férias valem mais do que o aviso de hoje, e sem aviso não há linha", () => {
    expect(statusDaPausa({ hoje: true, voltaEm: "2027-01-10" }, "pets")?.forte).toBe("De férias")
    expect(statusDaPausa({ hoje: false, voltaEm: null }, "pets")).toBeNull()
    expect(statusDaPausa(undefined, "pets")).toBeNull()
  })

  it("envia uma informação por vez e lê o que ficou gravado", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ atendimento: { modos: ["entrega"], pagamentos: [], pausa: null } }),
    )
    vi.stubGlobal("fetch", fetch)
    await expect(mudarAtendimento({ modos: ["entrega"] })).resolves.toEqual({
      modos: ["entrega"],
      pagamentos: [],
      pausa: null,
    })
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain("/api/app/negocio/atendimento")
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(String(init.body))).toEqual({ modos: ["entrega"] })
  })
})
