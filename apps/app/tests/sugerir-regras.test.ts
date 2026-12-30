import { beforeEach, describe, expect, it } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { TEXTOS } from "@/src/ds"
import { mensagemDaFalha } from "@/src/negocios/falha"
import {
  AVISO_DO_TELEFONE,
  acompanharLimpezaDoRascunhoDaSugestao,
  apagarRascunhoDaSugestao,
  arquivoDaFotoDaSugestao,
  CAMPOS_DA_SUGESTAO_VAZIOS,
  CATEGORIAS_DA_SUGESTAO,
  DETALHE_DA_SUGESTAO_RECEBIDA,
  dadosDaSugestao,
  errosDaSugestao,
  guardarRascunhoDaSugestao,
  lerRascunhoDaSugestao,
  limparRascunhoDaSugestao,
  limparRascunhosDaSugestao,
  RASCUNHO_DA_SUGESTAO_VAZIO,
  rotuloDaCategoriaDaSugestao,
  rotuloDaSituacaoDaSugestao,
  TITULO_DA_SUGESTAO_RECEBIDA,
  telefoneDaSugestaoValido,
} from "@/src/negocios/sugestao"

const VALIDOS = {
  nome: "Padaria Central",
  categoria: "alimentacao",
  bairro: "Centro",
  telefone: "(92) 99999-9999",
}

beforeEach(() => {
  limparRascunhosDaSugestao()
})

describe("validação da sugestão de negócio", () => {
  it("aceita nome, categoria, bairro e telefone válidos", () => {
    expect(errosDaSugestao(VALIDOS)).toEqual({})
    expect(errosDaSugestao({ ...VALIDOS, nome: "ab" })).toEqual({})
    expect(errosDaSugestao({ ...VALIDOS, nome: "a".repeat(80) })).toEqual({})
    expect(errosDaSugestao({ ...VALIDOS, bairro: "ab" })).toEqual({})
    expect(errosDaSugestao({ ...VALIDOS, bairro: "b".repeat(60) })).toEqual({})
  })

  it("recusa nome fora de 2 a 80, vazio e com nul (negativo)", () => {
    for (const nome of ["", " ", "a", "a".repeat(81), "pa\0daria"]) {
      expect(errosDaSugestao({ ...VALIDOS, nome }).nome).toMatch(/2 a 80/)
    }
  })

  it("recusa categoria vazia ou desconhecida e aceita todas as do servidor", () => {
    expect(errosDaSugestao({ ...VALIDOS, categoria: "" }).categoria).toBe("Escolha uma categoria.")
    expect(errosDaSugestao({ ...VALIDOS, categoria: "banco" }).categoria).toBe(
      "Escolha uma categoria.",
    )
    expect(CATEGORIAS_DA_SUGESTAO).toHaveLength(12)
    for (const categoria of CATEGORIAS_DA_SUGESTAO) {
      expect(errosDaSugestao({ ...VALIDOS, categoria })).toEqual({})
      expect(rotuloDaCategoriaDaSugestao(categoria)).not.toBe(categoria)
    }
  })

  it("recusa bairro fora de 2 a 60 e com nul (negativo)", () => {
    for (const bairro of ["", "x", "b".repeat(61), "cen\0tro"]) {
      expect(errosDaSugestao({ ...VALIDOS, bairro }).bairro).toMatch(/2 a 60/)
    }
  })

  it("aceita celular, fixo e 0800 com máscara e +55; recusa o resto (negativo)", () => {
    for (const telefone of [
      "(92) 99999-9999",
      "+55 92 99999-9999",
      "92999999999",
      "92 3333-4444",
      "0800 123 4567",
      "(92) 3333-4444",
    ]) {
      expect(telefoneDaSugestaoValido(telefone)).toBe(true)
      expect(errosDaSugestao({ ...VALIDOS, telefone })).toEqual({})
    }
    for (const telefone of [
      "",
      "123",
      "telefone",
      "92 9999-8888",
      "92 88888-8888",
      "0".repeat(41),
    ]) {
      expect(telefoneDaSugestaoValido(telefone)).toBe(false)
      expect(errosDaSugestao({ ...VALIDOS, telefone }).telefone).toBe("Informe um telefone válido.")
    }
  })

  it("monta os dados aparados e só manda foto quando existe", () => {
    const foto = new File(["x"], "foto.png", { type: "image/png" })
    const semFoto = dadosDaSugestao({
      cidadeId: "cidade-1",
      campos: { ...VALIDOS, nome: "  Padaria  ", bairro: " Centro " },
      foto: undefined,
    })
    expect(semFoto).toEqual({
      cidadeId: "cidade-1",
      nome: "Padaria",
      categoria: "alimentacao",
      bairro: "Centro",
      telefone: "(92) 99999-9999",
    })
    expect("foto" in semFoto).toBe(false)
    expect(dadosDaSugestao({ cidadeId: "cidade-1", campos: VALIDOS, foto }).foto).toBe(foto)
  })
})

describe("rascunho da sugestão só em memória, por conta", () => {
  it("guarda o rascunho de uma conta e isola a outra", () => {
    guardarRascunhoDaSugestao("conta-a", {
      nome: "Padaria",
      categoria: "alimentacao",
      bairro: "Centro",
      foto: null,
    })
    expect(lerRascunhoDaSugestao("conta-a")).toMatchObject({ nome: "Padaria" })
    expect(lerRascunhoDaSugestao("conta-b")).toEqual(RASCUNHO_DA_SUGESTAO_VAZIO)
  })

  it("o rascunho não tem campo de telefone: contato de terceiro fica na tela", () => {
    guardarRascunhoDaSugestao("conta-a", {
      nome: "Padaria",
      categoria: "alimentacao",
      bairro: "Centro",
      foto: null,
    })
    const rascunho = lerRascunhoDaSugestao("conta-a")
    expect(Object.keys(rascunho).sort()).toEqual(["bairro", "categoria", "foto", "nome"])
    expect(JSON.stringify(rascunho)).not.toContain("telefone")
    expect(JSON.stringify(rascunho)).not.toContain("99999")
  })

  it("rascunho vazio some e limpar apaga só a conta pedida", () => {
    guardarRascunhoDaSugestao("conta-a", { ...RASCUNHO_DA_SUGESTAO_VAZIO, nome: "X" })
    guardarRascunhoDaSugestao("conta-b", { ...RASCUNHO_DA_SUGESTAO_VAZIO, nome: "Y" })
    limparRascunhoDaSugestao("conta-a")
    expect(lerRascunhoDaSugestao("conta-a")).toEqual(RASCUNHO_DA_SUGESTAO_VAZIO)
    expect(lerRascunhoDaSugestao("conta-b").nome).toBe("Y")
    guardarRascunhoDaSugestao("conta-b", RASCUNHO_DA_SUGESTAO_VAZIO)
    expect(lerRascunhoDaSugestao("conta-b")).toEqual(RASCUNHO_DA_SUGESTAO_VAZIO)
  })

  it("confirmação limpa a instância remontada, mas não apaga texto novo digitado durante o envio", () => {
    const enviado = {
      nome: "Padaria Central",
      categoria: "alimentacao",
      bairro: "Centro",
      foto: null,
    }
    guardarRascunhoDaSugestao("conta-a", enviado)
    let tela = { ...lerRascunhoDaSugestao("conta-a") }
    const parar = acompanharLimpezaDoRascunhoDaSugestao("conta-a", () => {
      tela = {
        nome: tela.nome === enviado.nome ? "" : tela.nome,
        categoria: tela.categoria === enviado.categoria ? "" : tela.categoria,
        bairro: tela.bairro === enviado.bairro ? "" : tela.bairro,
        foto: tela.foto === enviado.foto ? null : tela.foto,
      }
    })

    apagarRascunhoDaSugestao("conta-a", enviado)
    expect(lerRascunhoDaSugestao("conta-a")).toEqual(RASCUNHO_DA_SUGESTAO_VAZIO)
    expect(tela).toEqual(RASCUNHO_DA_SUGESTAO_VAZIO)

    // Texto novo durante o envio: a confirmação não pode apagá-lo.
    const novo = { ...enviado, nome: "Padaria Nova" }
    guardarRascunhoDaSugestao("conta-a", novo)
    apagarRascunhoDaSugestao("conta-a", enviado)
    expect(lerRascunhoDaSugestao("conta-a").nome).toBe("Padaria Nova")
    parar()
  })
})

describe("foto da sugestão e textos", () => {
  it("converte a prévia data URL em arquivo e ignora prévia torta (negativo)", () => {
    const png = `data:image/png;base64,${btoa("abc")}`
    const arquivo = arquivoDaFotoDaSugestao(png)
    expect(arquivo).toBeInstanceOf(File)
    expect(arquivo?.type).toBe("image/png")
    expect(arquivo?.name).toBe("sugestao.png")
    expect(arquivo?.size).toBe(3)
    expect(arquivoDaFotoDaSugestao("nao-e-data-url")).toBeUndefined()
    expect(arquivoDaFotoDaSugestao("data:image/webp;base64,@@@")).toBeUndefined()
  })

  it("mostra só Recebida ou Analisada, sem prometer publicação nem prazo", () => {
    expect(rotuloDaSituacaoDaSugestao("recebida")).toBe("Recebida")
    expect(rotuloDaSituacaoDaSugestao("analisada")).toBe("Analisada")
    expect(TITULO_DA_SUGESTAO_RECEBIDA).toBe("Recebemos sua sugestão")
    expect(DETALHE_DA_SUGESTAO_RECEBIDA).not.toMatch(/publicad|prazo|dias|semana|já existe/i)
    expect(TEXTOS.ajuda.sugestao).toContain("confere antes de publicar")
    // O aviso sai em qualquer desfecho: não promete que o negócio vai aparecer.
    expect(TEXTOS.ajuda.sugestao).not.toContain("aparecer")
    expect(AVISO_DO_TELEFONE).toContain("não o pessoal de alguém sem autorização")
  })

  it("não mostra campo de telefone vazio como erro antes de enviar", () => {
    expect(errosDaSugestao(CAMPOS_DA_SUGESTAO_VAZIOS).telefone).toBe("Informe um telefone válido.")
  })
})

describe("mensagens de falha da sugestão", () => {
  it("400 usa a orientação do servidor e mantém os dados", () => {
    expect(
      mensagemDaFalha(
        new FalhaDaApi("invalido", 400, "dados-invalidos", "Informe o nome do negócio."),
        "sugestao",
      ),
    ).toBe("Informe o nome do negócio.")
    expect(mensagemDaFalha(new FalhaDaApi("invalido", 400), "sugestao")).toContain(
      "Confira os dados",
    )
    expect(mensagemDaFalha(new FalhaDaApi("invalido", 400, "foto-invalida"), "sugestao")).toContain(
      "Escolha outra imagem",
    )
  })

  it("403 de nível explica que pode enviar sem foto", () => {
    const texto = mensagemDaFalha(
      new FalhaDaApi("recusado", 403, "nivel-dois-necessario"),
      "sugestao",
    )
    expect(texto).toContain("verificação de documento")
    expect(texto).toContain("sem foto")
    expect(mensagemDaFalha(new FalhaDaApi("recusado", 403), "sugestao")).toContain(
      "não pode enviar sugestões",
    )
  })

  it("429, 503, sem conexão e erro comum viram frases da tela", () => {
    expect(mensagemDaFalha(new FalhaDaApi("limite", 429), "sugestao")).toBe(
      "Sua família já enviou sugestões demais hoje. Tente de novo amanhã.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("indisponivel", 503), "sugestao")).toBe(
      "O serviço está indisponível agora. Tente de novo em instantes.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("rede", 0), "sugestao")).toBe(
      "Sem conexão. Confira a internet e tente de novo.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("nao-encontrado", 404), "sugestao")).toBe(
      "Não foi possível confirmar sua cidade atual. Tente de novo.",
    )
    expect(mensagemDaFalha(new Error("segredo"), "sugestao")).toBe(
      "Não foi possível concluir a sugestão. Seus dados continuam aqui; tente de novo.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("limite", 429), "sugestoes")).toBe(
      "Muitas tentativas seguidas. Espere um pouco.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("rede", 0), "sugestoes")).toBe(
      "Sem conexão. Confira a internet e tente de novo.",
    )
  })
})
