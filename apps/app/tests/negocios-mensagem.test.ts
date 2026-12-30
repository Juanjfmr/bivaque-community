import { describe, expect, it } from "vitest"
import type { Negocio } from "@/lib/dados/negocios"
import {
  acoesDaFicha,
  ehDonaDaFicha,
  fichaVazia,
  textoParaCompartilhar,
} from "@/src/negocios/ficha"
import { duvidasDoNegocio, escreverMensagem } from "@/src/negocios/mensagem"

function negocio(partes: Partial<Negocio> = {}): Negocio {
  return {
    id: "7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60",
    nome: "Climatiza",
    categoria: "assistencia_tecnica",
    categoriaNome: "Assistência técnica",
    descricao: null,
    reivindicado: false,
    indicacoes: 0,
    salvo: false,
    cidade: "Cidade Nova",
    instagram: null,
    linkExterno: null,
    telefone: "+5592988887777",
    telefoneSecundario: null,
    podePedir: true,
    servicos: [],
    horario: null,
    bairros: [],
    modos: [],
    pagamentos: [],
    fotos: [],
    ...partes,
  }
}

const ids = (partes: Partial<Negocio>) => duvidasDoNegocio(negocio(partes)).map((d) => d.id)

describe("mensagem montada na ficha", () => {
  it("só pergunta o que a página ainda não responde", () => {
    expect(ids({})).toContain("bairro")
    expect(ids({ bairros: ["Flores"] })).not.toContain("bairro")
    expect(ids({ categoria: "pets" })).toContain("horario")
    expect(ids({ categoria: "pets", horario: "Seg a sex" })).not.toContain("horario")
    expect(ids({ categoria: "alimentacao" })).toContain("entrega")
    expect(ids({ categoria: "pets" })).not.toContain("entrega")
  })

  it("pagamento, entrega e garantia já informados saem das perguntas", () => {
    expect(ids({})).toEqual(expect.arrayContaining(["pagamento", "garantia"]))
    expect(ids({ pagamentos: ["pix"] })).not.toContain("pagamento")
    expect(ids({ modos: ["garantia"] })).not.toContain("garantia")
    expect(ids({ categoria: "alimentacao", modos: ["entrega"] })).not.toContain("entrega")
  })

  it("junta serviços e dúvidas na ordem, e sem escolha só cumprimenta", () => {
    expect(escreverMensagem([], [])).toBe("Oi! Vi seu contato no Bivaque.")
    const pix = duvidasDoNegocio(negocio()).filter((d) => d.id === "pagamento")
    expect(escreverMensagem(["Limpeza de split", "PMOC", "Instalação"], pix)).toBe(
      "Oi! Vi seu contato no Bivaque. Quero saber sobre limpeza de split, PMOC e instalação. Aceita Pix ou cartão?",
    )
  })
})

describe("o que cabe pedir sobre a página", () => {
  it("quem é dono não relata nem assume a própria página", () => {
    const dona = negocio({ reivindicado: true, podePedir: false })
    expect(ehDonaDaFicha(dona)).toBe(true)
    expect(acoesDaFicha(dona).map((a) => a.folha)).toEqual(["remover"])
    expect(ehDonaDaFicha(negocio({ reivindicado: false, podePedir: false }))).toBe(false)
    expect(acoesDaFicha(negocio()).map((a) => a.folha)).toEqual(["assumir", "corrigir", "remover"])
  })

  it("página vazia é a que não tem foto, texto nem serviço", () => {
    expect(fichaVazia(negocio({ descricao: "  " }))).toBe(true)
    expect(fichaVazia(negocio({ descricao: "Limpeza de ar." }))).toBe(false)
    expect(
      fichaVazia(negocio({ fotos: [{ url: "https://exemplo.invalid/f.jpg", descricao: null }] })),
    ).toBe(false)
  })

  it("compartilhar leva o endereço da página e nunca o telefone (negativo)", () => {
    const texto = textoParaCompartilhar(negocio())
    expect(texto).toContain("https://www.bivaque.app/app/negocio/7f1c2a9e")
    expect(texto).toContain("Cidade Nova")
    expect(texto).not.toMatch(/98888|7777/)
  })
})
