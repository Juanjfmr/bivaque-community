import { afterEach, describe, expect, it, vi } from "vitest"
import { lerMinhaOferta, lerOfertasDeHoje, publicarOferta } from "@/lib/dados/ofertas"
import { erroDaOferta, linkParaMandar, temTelefone } from "@/src/hoje/oferta"

const OFERTA = {
  id: "o1",
  negocio: "n1",
  nome: "Doce Aroma",
  bairro: null,
  texto: "Bolo de pote",
  preco: "R$ 12",
  minha: false,
}
const responder = (corpo: unknown) => {
  const buscar = vi.fn(async (_url: string, _opcoes?: RequestInit) =>
    Promise.resolve(new Response(JSON.stringify(corpo), { status: 200 })),
  )
  vi.stubGlobal("fetch", buscar)
  return buscar
}

describe("o que tem hoje", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("recusa telefone escrito de qualquer jeito, sem barrar preço e quantidade", () => {
    for (const texto of ["(92) 98111-0001", "9 8 1 1 1 0 0 0 1", "chame 92.98111.0001"])
      expect(temTelefone(texto)).toBe(true)
    expect(temTelefone("12 pães por R$ 10,00 até 18h")).toBe(false)
    expect(erroDaOferta("Bolo", "")).toBe("Conte em poucas palavras o que você tem hoje.")
    expect(erroDaOferta("Bolo de pote 9811", "10001")).toMatch(/Tire o telefone/)
    expect(erroDaOferta("Bolo de pote", "R$ 12")).toBeNull()
  })

  it("mandar leva o aviso e o link da página, nada mais", () => {
    const texto = new URL(linkParaMandar(OFERTA)).searchParams.get("text")
    expect(texto).toBe(
      "Hoje em Doce Aroma: Bolo de pote, R$ 12\nhttps://www.bivaque.app/app/negocio/n1",
    )
  })

  it("lê e publica pelo contrato e recusa o que foge dele", async () => {
    responder({ ofertas: [OFERTA] })
    expect(await lerOfertasDeHoje()).toEqual([OFERTA])
    responder({ ofertas: [{ ...OFERTA, nome: "" }] })
    await expect(lerOfertasDeHoje()).rejects.toMatchObject({ codigo: "indisponivel" })
    responder({ oferta: null })
    expect(await lerMinhaOferta()).toBeNull()
    const buscar = responder({ oferta: { texto: "Bolo de pote", preco: null, noAr: true } })
    expect(await publicarOferta({ texto: "Bolo de pote", preco: "" })).toEqual({
      texto: "Bolo de pote",
      preco: null,
      noAr: true,
    })
    expect(buscar.mock.calls[0]?.[1]?.method).toBe("PUT")
  })
})
