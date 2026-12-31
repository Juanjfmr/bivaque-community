import { describe, expect, it, vi } from "vitest"
import type { PreferenciasDeAviso } from "@/lib/dados/avisos"
import { SEM_FORCA } from "@/lib/voce/afiliacao"
import { escopoDaConta, fixarEscopoDaConta } from "@/src/sessao/cache"
import { camposDeAfilicao, dadosDeAfilicao, validarOm } from "@/src/voce/afiliacao"
import { chaveDaAfiliacao, gravarNaContaSeMesmoEscopo } from "@/src/voce/consulta"
import {
  AVISO_DO_CONVITE,
  conviteVencido,
  emailDeConviteValido,
  rotuloDoConvite,
  textoDaValidade,
  textoDeQuemConvida,
  textoDoVinculo,
} from "@/src/voce/familia"
import { iniciaisDoNome } from "@/src/voce/formato"
import {
  canalLigado,
  canalLigadoEmAlgum,
  comCanal,
  comCanalEmTodos,
  comResumoDaCidade,
  comTipoDeAviso,
  ehResumoDaCidade,
} from "@/src/voce/preferencias"

function preferencias(): PreferenciasDeAviso {
  return {
    comments: true,
    events: false,
    productNews: false,
    indications: true,
    messages: true,
    convites: true,
    silencio: false,
    procura: true,
    procuraNoCelular: false,
    lembretes: true,
    lembretesNoCelular: false,
    resumoCidade: "off",
    channels: [
      { notificationType: "comments", channel: "in_app", enabled: true },
      { notificationType: "comments", channel: "email", enabled: true },
      { notificationType: "comments", channel: "push", enabled: false },
    ],
  }
}

describe("Força e OM", () => {
  const VAZIA = { armedForce: null, om: null, armedForceVisible: false, omVisible: false }

  it("lê o valor gravado como está; Força fora do enum vira Nenhuma, com a chave desligada", () => {
    expect(
      camposDeAfilicao({
        armedForce: "marinha",
        om: "1º Distrito Naval",
        armedForceVisible: true,
        omVisible: false,
      }),
    ).toEqual({
      forca: "marinha",
      om: "1º Distrito Naval",
      forcaVisivel: true,
      omVisivel: false,
    })
    expect(camposDeAfilicao(VAZIA)).toEqual({
      forca: SEM_FORCA,
      om: "",
      forcaVisivel: false,
      omVisivel: false,
    })
    expect(
      camposDeAfilicao({ ...VAZIA, armedForce: "forca-inventada", armedForceVisible: true }),
    ).toMatchObject({ forca: SEM_FORCA, forcaVisivel: false })
  })

  it("a OM aceita vazio e até 80 caracteres; recusa 81, CPF e CEP", () => {
    expect(validarOm("")).toBeNull()
    expect(validarOm("1º Distrito Naval")).toBeNull()
    expect(validarOm("a".repeat(80))).toBeNull()
    expect(validarOm("a".repeat(81))).toBe("Use até 80 caracteres na unidade.")
    expect(validarOm("CPF 529.982.247-25")).toBe("A unidade não pode conter um CPF.")
    expect(validarOm("CEP 69050-000")).toBe("A unidade não pode conter um CEP.")
  })

  it("o corpo leva as duas chaves, uma independente da outra", () => {
    const campos = { forca: "marinha", om: "  1º Distrito  " }
    expect(dadosDeAfilicao({ ...campos, forcaVisivel: true, omVisivel: false })).toEqual({
      armedForce: "marinha",
      om: "1º Distrito",
      armedForceVisible: true,
      omVisible: false,
    })
    expect(dadosDeAfilicao({ ...campos, forcaVisivel: false, omVisivel: true })).toMatchObject({
      armedForceVisible: false,
      omVisible: true,
    })
  })

  it("o corpo apaga com nulo, e campo vazio nunca vai com a chave ligada", () => {
    expect(
      dadosDeAfilicao({ forca: SEM_FORCA, om: "  ", forcaVisivel: true, omVisivel: true }),
    ).toEqual(VAZIA)
    expect(
      dadosDeAfilicao({ forca: "inventada", om: "", forcaVisivel: true, omVisivel: true }),
    ).toEqual(VAZIA)
  })
})

describe("preferências de aviso", () => {
  it("alterna os tipos pelo nome do servidor, inclusive product_news", () => {
    const ligadas = comTipoDeAviso(preferencias(), "product_news", true)
    expect(ligadas.productNews).toBe(true)
    const desligadas = comTipoDeAviso(ligadas, "comments", false)
    expect(desligadas.comments).toBe(false)
    expect(desligadas.productNews).toBe(true)
  })

  it("troca o resumo da cidade só entre os valores do servidor", () => {
    expect(ehResumoDaCidade("off")).toBe(true)
    expect(ehResumoDaCidade("daily")).toBe(true)
    expect(ehResumoDaCidade("weekly")).toBe(true)
    expect(ehResumoDaCidade("monthly")).toBe(false)
    expect(comResumoDaCidade(preferencias(), "weekly").resumoCidade).toBe("weekly")
  })

  it("liga, desliga e cria o par tipo × canal sem repetir", () => {
    const antes = preferencias()
    expect(canalLigado(antes, "comments", "in_app")).toBe(true)
    expect(canalLigado(antes, "comments", "push")).toBe(false)
    const desligado = comCanal(antes, "comments", "in_app", false)
    expect(canalLigado(desligado, "comments", "in_app")).toBe(false)
    const criado = comCanal(antes, "messages", "email", true)
    expect(canalLigado(criado, "messages", "email")).toBe(true)
    expect(criado.channels).toHaveLength(antes.channels.length + 1)
    const desligado2 = comCanal(criado, "messages", "email", false)
    expect(canalLigado(desligado2, "messages", "email")).toBe(false)
    expect(desligado2.channels).toHaveLength(antes.channels.length + 1)
  })

  it("o interruptor do canal muda só os tipos que a tela mostra", () => {
    const antes = comCanal(preferencias(), "events", "push", true)
    expect(canalLigadoEmAlgum(antes, "push")).toBe(false)
    expect(canalLigadoEmAlgum(antes, "email")).toBe(true)
    const ligado = comCanalEmTodos(antes, "push", true)
    for (const tipo of ["comments", "product_news", "indications", "messages"] as const) {
      expect(canalLigado(ligado, tipo, "push"), tipo).toBe(true)
    }
    const desligado = comCanalEmTodos(ligado, "push", false)
    expect(canalLigadoEmAlgum(desligado, "push")).toBe(false)
    expect(canalLigado(desligado, "events", "push")).toBe(true)
    expect(canalLigado(desligado, "comments", "in_app")).toBe(true)
  })

  it("Avisar no celular leva junto os lembretes e o que você procura; o e-mail não", () => {
    const ligado = comCanalEmTodos(preferencias(), "push", true)
    expect(ligado).toMatchObject({ lembretesNoCelular: true, procuraNoCelular: true })
    expect(canalLigadoEmAlgum({ ...preferencias(), procuraNoCelular: true }, "push")).toBe(true)
    expect(comCanalEmTodos(ligado, "push", false).lembretesNoCelular).toBe(false)
    expect(comCanalEmTodos(preferencias(), "email", true).lembretesNoCelular).toBe(false)
    expect(canalLigadoEmAlgum({ ...preferencias(), lembretesNoCelular: true }, "push")).toBe(true)
  })
})

describe("família", () => {
  it("valida o e-mail e explica o convite real de 7 dias", () => {
    expect(emailDeConviteValido("joao@exemplo.com")).toBe(true)
    expect(emailDeConviteValido("  joao@exemplo.com ")).toBe(true)
    expect(emailDeConviteValido("joao")).toBe(false)
    expect(emailDeConviteValido("joao@")).toBe(false)
    expect(emailDeConviteValido("")).toBe(false)
    expect(AVISO_DO_CONVITE).toContain("7 dias")
    expect(AVISO_DO_CONVITE).toContain("recebe por e-mail uma chave")
  })

  it("mostra o vínculo como ele é, sem prometer convite a quem não pode", () => {
    expect(textoDoVinculo(true)).toBe("Sua conta tem um vínculo familiar aceito.")
    expect(textoDoVinculo(false)).toBe("Nenhum vínculo familiar aceito ainda.")
    expect(textoDeQuemConvida(true)).toContain("pode convidar")
    expect(textoDeQuemConvida(false)).toContain("não pode enviar convites")
  })

  it("convite vencido não vira 'válido até'; sem máscara não inventa e-mail", () => {
    const agora = Date.parse("2026-12-23T12:00:00.000Z")
    expect(conviteVencido("2030-01-15T12:00:00.000Z", agora)).toBe(false)
    expect(conviteVencido("2026-12-20T12:00:00.000Z", agora)).toBe(true)
    expect(textoDaValidade("2026-12-20T12:00:00.000Z", agora)).toBe("Convite vencido")
    expect(textoDaValidade("2030-01-15T12:00:00.000Z", agora)).toContain("Válido até")
    expect(rotuloDoConvite({ emailMascarado: null })).toBe("Convite por e-mail")
    expect(rotuloDoConvite({ emailMascarado: "jo***@gm***.com" })).toBe("jo***@gm***.com")
  })
})

describe("iniciais do nome", () => {
  it("usa as duas primeiras palavras e lida com nome vazio", () => {
    expect(iniciaisDoNome("Ana Souza")).toBe("AS")
    expect(iniciaisDoNome("  ana   maria souza ")).toBe("AM")
    expect(iniciaisDoNome("Ana")).toBe("A")
    expect(iniciaisDoNome("")).toBe("")
  })
})

describe("cache da gravação depois de fechar a tela", () => {
  it("grava na chave da conta que enviou; escopo diferente não grava", () => {
    const CONTA = "a".repeat(32)
    const OUTRA = "b".repeat(32)
    fixarEscopoDaConta(CONTA)
    const escrever = vi.fn()
    const cliente = { setQueryData: escrever } as never
    expect(
      gravarNaContaSeMesmoEscopo(cliente, escopoDaConta(), chaveDaAfiliacao(CONTA), {
        armedForce: "marinha",
        om: "1º Distrito Naval",
      }),
    ).toBe(true)
    expect(escrever).toHaveBeenCalledWith(chaveDaAfiliacao(CONTA), {
      armedForce: "marinha",
      om: "1º Distrito Naval",
    })

    fixarEscopoDaConta(OUTRA)
    expect(
      gravarNaContaSeMesmoEscopo(cliente, CONTA, chaveDaAfiliacao(CONTA), {
        armedForce: null,
        om: null,
      }),
    ).toBe(false)
    expect(escrever).toHaveBeenCalledTimes(1)
  })
})
