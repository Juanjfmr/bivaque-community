import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { TOPICOS_DAS_PERGUNTAS } from "@/lib/dados/perguntas"
import { haQuanto } from "@/lib/ha-quanto"
import { dataDaqui } from "@/src/desapegos/datas"
import {
  CAMPOS_DO_DESAPEGO_VAZIOS,
  camposVazios,
  centavosDoPreco,
  validarFormulario,
} from "@/src/desapegos/formulario"
import { alertaDeGolpe } from "@/src/desapegos/golpe"
import { camposComPadroes, categoriaSugerida, faltaNoDesapego } from "@/src/desapegos/sugestoes"
import { precoComMilhar, precoDigitado } from "@/src/ds"
import { textoComLink } from "@/src/navegacao/compartilhar"
import { dicaDaResposta } from "@/src/perguntas/formulario"
import {
  assuntoSugerido,
  coisaDoTexto,
  ehPedido,
  falaDe,
  servicoDaPergunta,
} from "@/src/perguntas/sugestoes"

describe("perguntar: o que o app adianta", () => {
  it.each([
    ["Alguém indica quem limpe ar-condicionado?", "servicos_locais"],
    ["Pediatra que atenda pelo plano?", "saude_bem_estar"],
    ["Escola boa perto da vila?", "educacao"],
    ["Quem faz bolo de aniversário?", "alimentacao"],
    ["Quem faz frete no sábado?", "transporte"],
    ["Como funciona a vistoria do aluguel?", "moradia"],
    ["Tem aula de natação?", "esporte_lazer"],
    ["Tudo bem por aí?", ""],
  ])("sugere o assunto de %s", (texto, esperado) => {
    expect(assuntoSugerido(texto)).toBe(esperado)
  })

  it("só sugere assunto que o servidor aceita", () => {
    const aceitos = TOPICOS_DAS_PERGUNTAS.map((topico) => topico.id)
    for (const texto of ["escola", "médico", "bolo", "frete", "aluguel", "academia", "pintor"]) {
      expect(aceitos).toContain(assuntoSugerido(texto))
    }
  })

  it("reconhece o pedido e a coisa procurada", () => {
    expect(ehPedido("Procuro berço usado")).toBe(true)
    expect(ehPedido("Alguém procura berço?")).toBe(false)
    expect(coisaDoTexto("Procuro um berço usado")).toBe("berço")
    expect(servicoDaPergunta("Procuro eletricista")).toBe("")
  })

  it("não chuta negócio quando não reconhece o serviço nem quando o nome não fala dele", () => {
    expect(servicoDaPergunta("Alguém indica eletricista?")).toBe("eletric")
    expect(servicoDaPergunta("Onde fica a praia mais calma?")).toBe("")
    expect(falaDe("Nélio Ar-Condicionado", "ar condicionado")).toBe(true)
    expect(falaDe("Educar Manaus", "ar condicionado")).toBe(false)
  })
})

describe("responder: a linha embaixo da caixa", () => {
  it("diz que o nome aparece, pede mais texto e conta perto do limite", () => {
    expect(dicaDaResposta(" ")).toBe("Seu nome aparece na resposta.")
    expect(dicaDaResposta("oi")).toBe("Escreva um pouco mais.")
    expect(dicaDaResposta("Chame o Nélio")).toBe("Pronto para enviar")
    expect(dicaDaResposta("a".repeat(1900))).toBe("1900 de 2000")
  })

  it("nenhuma tela da Comunidade promete que o nome não aparece", () => {
    const pasta = join(import.meta.dirname, "../src/telas/comunidade")
    for (const arquivo of readdirSync(pasta)) {
      expect(readFileSync(join(pasta, arquivo), "utf8"), arquivo).not.toMatch(
        /nome não aparece|anônim/i,
      )
    }
  })
})

describe("anunciar: padrões e preço", () => {
  const padroes = { hoje: "2026-03-10", bairro: "Centro" }

  it("preenche sem gravar: o rascunho vazio continua vazio", () => {
    const prontos = camposComPadroes(CAMPOS_DO_DESAPEGO_VAZIOS, padroes)
    expect(prontos).toMatchObject({
      categoria: "outros",
      condicao: "used",
      bairro: "Centro",
      disponivelAte: "2026-04-09",
    })
    expect(camposVazios(CAMPOS_DO_DESAPEGO_VAZIOS)).toBe(true)
  })

  it("a escolha da pessoa vale mais que o padrão", () => {
    const escolhidos = {
      ...CAMPOS_DO_DESAPEGO_VAZIOS,
      titulo: "Sofá",
      categoria: "outros",
      condicao: "new",
      bairro: "Aleixo",
      disponivelAte: "2026-03-17",
      pagamento: "pix",
    }
    expect(camposComPadroes(escolhidos, padroes)).toEqual(escolhidos)
  })

  it("deduz a categoria e soma dias atravessando o mês", () => {
    expect(categoriaSugerida("Berço branco")).toBe("infantil")
    expect(categoriaSugerida("Sofá de 3 lugares")).toBe("casa_moveis")
    expect(categoriaSugerida("Coisa")).toBe("outros")
    expect(dataDaqui("2026-12-25", 7)).toBe("2027-01-01")
  })

  it("diz o que falta, na ordem da tela", () => {
    const falta = (campos: Partial<typeof CAMPOS_DO_DESAPEGO_VAZIOS>) => {
      const prontos = camposComPadroes({ ...CAMPOS_DO_DESAPEGO_VAZIOS, ...campos }, padroes)
      return faltaNoDesapego(
        prontos,
        validarFormulario(prontos, { novo: true, hoje: padroes.hoje }),
      )
    }
    expect(falta({})).toBe("Diga o que é.")
    expect(falta({ titulo: "Mesa" })).toBe("Coloque o preço ou escolha doar.")
    expect(falta({ titulo: "Mesa", preco: "10" })).toBe("")
    expect(falta({ titulo: "Mesa", modo: "doar", descricao: "Boa." })).toBe("")
  })

  it("o preço aceita milhar e centavos sem trocar o valor", () => {
    expect(precoDigitado("1.250,5")).toBe("1250,5")
    expect(precoDigitado("007")).toBe("7")
    expect(precoDigitado(",5")).toBe("0,5")
    expect(precoComMilhar("1250,5")).toBe("1.250,5")
    expect(centavosDoPreco(precoDigitado("1.250,50"))).toBe(125_050)
  })
})

describe("alerta de golpe", () => {
  const base = { meu: false, precoCents: 90_000, status: "active" }
  it("muda para quem compra, recebe doação e vende", () => {
    expect(alertaDeGolpe(base)?.titulo).toBe("Veja antes de pagar")
    expect(alertaDeGolpe({ ...base, precoCents: 0 })?.titulo).toBe("Doação não tem taxa")
    expect(alertaDeGolpe({ ...base, precoCents: null })?.titulo).toBe("Veja antes de pagar")
    expect(alertaDeGolpe({ ...base, meu: true })?.titulo).toBe(
      "Entregue só com o dinheiro na conta",
    )
  })
  it("não aparece para o dono de item encerrado ou doação", () => {
    expect(alertaDeGolpe({ ...base, meu: true, status: "sold" })).toBeNull()
    expect(alertaDeGolpe({ ...base, meu: true, precoCents: 0 })).toBeNull()
  })
})

describe("compartilhar e tempo", () => {
  it("leva só o título e o link", () => {
    expect(textoComLink(" Quem conserta? ", "/pergunta/1")).toBe(
      "Quem conserta?\nhttps://www.bivaque.app/app/pergunta/1",
    )
  })
  it("diz há quanto tempo", () => {
    const agora = new Date("2026-03-10T14:00:00Z")
    expect(haQuanto("2026-03-10T13:20:00Z", agora)).toBe("há 40 min")
    expect(haQuanto("2026-03-10T14:00:00Z", agora)).toBe("agora")
    expect(haQuanto("x", agora)).toBe("")
  })
})
