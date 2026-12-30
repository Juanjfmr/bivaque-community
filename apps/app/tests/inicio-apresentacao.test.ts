import { describe, expect, it } from "vitest"
import type { AnuncioDoInicio, PerguntaDoInicio } from "@/lib/dados/inicio"
import {
  descricaoDoAnuncio,
  diasAteAData,
  mostrarDesapegos,
  mostrarSeletorDeLente,
  mostrarVazioGeral,
  negocioDoInicio,
  podeVoltarParaCidade,
  rotuloDoEvento,
  separarPerguntas,
  tituloDaChegada,
  tituloDosDesapegos,
  vazioDosDesapegos,
} from "@/src/inicio/apresentacao"

function pergunta(id: string, respostas: number): PerguntaDoInicio {
  return { id, title: `Pergunta ${id}`, respostas, resolvida: false, criadaEm: null, grupo: null }
}

function anuncio(precoCentavos: number | null, bairro: string | null): AnuncioDoInicio {
  return { id: "a", title: "Berço", tipo: "item", precoCentavos, bairro, foto: null }
}

describe("Minha Mudança", () => {
  it("conta os dias pela data local, inclusive perto da meia-noite", () => {
    expect(diasAteAData("2026-12-23", new Date(2026, 11, 22, 23, 59))).toBe(1)
    expect(diasAteAData("2026-12-23", new Date(2026, 11, 23, 0, 1))).toBe(0)
    expect(diasAteAData("2026-12-30", new Date(2026, 11, 22, 12, 0))).toBe(8)
  })

  it("data passada vira zero e data torta vira null (negativo)", () => {
    expect(diasAteAData("2026-12-21", new Date(2026, 11, 22, 12, 0))).toBe(0)
    expect(diasAteAData("2026-02-30", new Date(2026, 1, 1))).toBeNull()
    expect(diasAteAData("23/12/2026", new Date(2026, 11, 22))).toBeNull()
  })

  it("fala os dias que faltam ou que já chegou", () => {
    expect(tituloDaChegada(1)).toBe("Falta 1 dia")
    expect(tituloDaChegada(3)).toBe("Faltam 3 dias")
    expect(tituloDaChegada(0)).toBe("Você já chegou")
    expect(tituloDaChegada(-2)).toBe("Você já chegou")
  })
})

describe("perguntas do Início", () => {
  it("põe em destaque a primeira sem resposta e lista depois as respondidas", () => {
    const { destaque, respondidas } = separarPerguntas([
      pergunta("respondida-1", 2),
      pergunta("sem-resposta", 0),
      pergunta("respondida-2", 1),
    ])
    expect(destaque?.id).toBe("sem-resposta")
    expect(respondidas.map((p) => p.id)).toEqual(["respondida-1", "respondida-2"])
  })

  it("sem pergunta sem resposta, destaca a primeira e não a repete na lista", () => {
    const { destaque, respondidas } = separarPerguntas([pergunta("p1", 4), pergunta("p2", 1)])
    expect(destaque?.id).toBe("p1")
    expect(respondidas.map((p) => p.id)).toEqual(["p2"])
  })

  it("lista vazia não inventa destaque nem resposta", () => {
    expect(separarPerguntas([])).toEqual({ destaque: null, esperando: [], respondidas: [] })
  })

  it("o mural passa no máximo por seis", () => {
    const perguntas = Array.from({ length: 10 }, (_, i) => pergunta(`sem-${i + 1}`, 0))
    expect(separarPerguntas(perguntas).esperando).toHaveLength(6)
    expect(separarPerguntas(perguntas, 6).destaque?.id).toBe("sem-1")
  })

  it("passa pelas que esperam resposta e lista até três respondidas", () => {
    const perguntas = [
      pergunta("sem-1", 0),
      pergunta("sem-2", 0),
      pergunta("sem-3", 0),
      pergunta("sem-4", 0),
      pergunta("sem-5", 0),
      pergunta("com-1", 2),
      pergunta("com-2", 1),
      pergunta("com-3", 3),
      pergunta("com-4", 4),
    ]
    const { destaque, esperando, respondidas } = separarPerguntas(perguntas)
    expect(destaque?.id).toBe("sem-1")
    expect(esperando).toHaveLength(5)
    expect(separarPerguntas(perguntas, 1).destaque?.id).toBe("sem-2")
    expect(separarPerguntas(perguntas, 5).destaque?.id).toBe("sem-1")
    expect(respondidas.map((p) => p.id)).toEqual(["com-1", "com-2", "com-3"])
  })
})

describe("rótulos do Início", () => {
  it("a lente Bairro só nomeia o bairro quando existe", () => {
    expect(tituloDosDesapegos("bairro", "Centro")).toBe("Desapegos no bairro Centro")
    expect(tituloDosDesapegos("cidade", "Centro")).toBe("Desapegos da cidade")
    expect(tituloDosDesapegos("bairro", null)).toBe("Desapegos da cidade")
    expect(tituloDosDesapegos("bairro", "   ")).toBe("Desapegos da cidade")
  })

  it("com bairro no perfil a seção de desapegos fica mesmo vazia", () => {
    expect(mostrarDesapegos("Centro", false)).toBe(true)
    expect(mostrarDesapegos(null, false)).toBe(false)
    expect(mostrarDesapegos("  ", false)).toBe(false)
    expect(mostrarDesapegos(null, true)).toBe(true)
  })

  it("o caminho de volta à Cidade aparece na lente Bairro com bairro confirmado", () => {
    expect(podeVoltarParaCidade("bairro", "Centro")).toBe(true)
    expect(podeVoltarParaCidade("bairro", null)).toBe(false)
    expect(podeVoltarParaCidade("cidade", "Centro")).toBe(false)
  })

  it("o vazio curto fala do bairro só na lente Bairro", () => {
    expect(vazioDosDesapegos("bairro", "Centro")).toBe("Nenhum desapego no bairro Centro ainda")
    expect(vazioDosDesapegos("cidade", "Centro")).toBe("Nenhum desapego na cidade ainda")
    expect(vazioDosDesapegos("bairro", null)).toBe("Nenhum desapego na cidade ainda")
  })

  it("o vazio geral só vale na lente Cidade", () => {
    expect(mostrarVazioGeral("cidade", true)).toBe(true)
    expect(mostrarVazioGeral("bairro", true)).toBe(false)
    expect(mostrarVazioGeral("cidade", false)).toBe(false)
  })

  it("o seletor de lente fica no vazio geral e na falha da troca de lente, com bairro confirmado", () => {
    // Vazio geral: tem dados (vazios), mas o seletor continua visível.
    expect(mostrarSeletorDeLente(true, true, true, false)).toBe(true)
    // Falha da troca de lente: sem dados e com erro, o seletor também fica.
    expect(mostrarSeletorDeLente(true, false, false, true)).toBe(true)
    // Sem bairro confirmado não há pílula para mostrar (negativo).
    expect(mostrarSeletorDeLente(false, true, true, false)).toBe(false)
    // Conteúdo normal já renderiza o seletor dentro da seção de desapegos.
    expect(mostrarSeletorDeLente(true, false, true, false)).toBe(false)
  })

  it("negócio do Início ganha rótulo e ícone da categoria; código desconhecido não some", () => {
    expect(negocioDoInicio({ id: "n", nome: "Clínica", categoria: "saude_e_bem_estar" })).toEqual({
      nome: "Clínica",
      tipo: "Saúde e bem-estar",
      icone: "medical_services",
    })
    expect(negocioDoInicio({ id: "n", nome: "Loja", categoria: "outra" })).toEqual({
      nome: "Loja",
      tipo: "outra",
      icone: "storefront",
    })
  })

  it("anúncio mostra preço e bairro só com o que veio do servidor", () => {
    expect(descricaoDoAnuncio(anuncio(25000, "Centro")).replace(/\s/g, " ")).toBe("R$ 250 · Centro")
    expect(descricaoDoAnuncio(anuncio(null, null))).toBe("A combinar")
    expect(descricaoDoAnuncio(anuncio(0, "Flores"))).toBe("Grátis · Flores")
  })

  it("evento junta data, hora e lugar sem inventar o que falta", () => {
    expect(rotuloDoEvento(null, null)).toBe("")
    expect(rotuloDoEvento(null, "Parque")).toBe("Parque")
    expect(rotuloDoEvento("nao-e-data", "Parque")).toBe("Parque")
    const completo = rotuloDoEvento("2026-11-08T14:00:00Z", "Parque")
    expect(completo).toContain("Parque")
    expect(completo).not.toContain("Invalid")
  })
})
