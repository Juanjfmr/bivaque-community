import { describe, expect, it } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { FalhaDaEntrada } from "@/src/entrada/servidor"
import {
  estadoDaFalha,
  mensagemDaFalha,
  pausadaSemDado,
  saidaDePermissao,
  telaDaLeitura,
} from "@/src/voce/falha"

describe("mensagem de falha da área Você", () => {
  it("401 vira sessão expirada; nunca pede para repetir o que não vai funcionar", () => {
    const falha = new FalhaDaApi("sem-sessao", 401)
    expect(mensagemDaFalha(falha, "perfil")).toBe(
      "Sua sessão expirou. Entre de novo para continuar.",
    )
    expect(mensagemDaFalha(falha, "exclusao")).toBe(
      "Sua sessão expirou. Entre de novo para continuar.",
    )
  })

  it("403 sem mensagem usa a frase da ação e não inventa permissão", () => {
    const falha = new FalhaDaApi("recusado", 403)
    expect(mensagemDaFalha(falha, "perfil")).toBe(
      "Não foi possível salvar o perfil. Seu texto continua aqui.",
    )
    expect(mensagemDaFalha(falha, "familia")).toBe(
      "Não foi possível carregar sua família. Tente de novo.",
    )
  })

  it("403 de nível 2 no convite explica a verificação de documento", () => {
    const falha = new FalhaDaApi("recusado", 403, "nivel-dois-necessario")
    expect(mensagemDaFalha(falha, "convite")).toContain("verificação de documento")
    expect(mensagemDaFalha(falha, "convite")).toContain("e-mail funcional")
  })

  it("503 vira indisponível com tentativa; a frase do servidor vem primeiro quando existe", () => {
    const semTexto = new FalhaDaApi("indisponivel", 503)
    expect(mensagemDaFalha(semTexto, "preferencias")).toBe(
      "O serviço está indisponível agora. Tente de novo em instantes.",
    )
    const comTexto = new FalhaDaApi(
      "indisponivel",
      503,
      null,
      "Não foi possível salvar o perfil. Seu texto continua aqui.",
    )
    expect(mensagemDaFalha(comTexto, "perfil")).toBe(
      "Não foi possível salvar o perfil. Seu texto continua aqui.",
    )
  })

  it("sem conexão e limite têm frases próprias e não somem no texto padrão", () => {
    expect(mensagemDaFalha(new FalhaDaApi("rede", 0), "contribuicoes")).toBe(
      "Sem conexão. Confira a internet e tente de novo.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("limite", 429), "salvos")).toBe(
      "Muitas tentativas seguidas. Espere um pouco.",
    )
  })

  it("as falhas da entrada (verificação, CPF e documento) também são traduzidas", () => {
    expect(mensagemDaFalha(new FalhaDaEntrada("rede", 0), "documento")).toBe(
      "Sem conexão. Confira a internet e tente de novo.",
    )
    expect(mensagemDaFalha(new FalhaDaEntrada("sem-sessao", 401), "cpf")).toBe(
      "Sua sessão expirou. Entre de novo para continuar.",
    )
    expect(mensagemDaFalha(new FalhaDaEntrada("recusado", 403), "cpf")).toBe(
      "Sua conta não pode fazer isso agora.",
    )
    expect(mensagemDaFalha(new FalhaDaEntrada("documento-recusado", 400), "documento")).toContain(
      "PDF, JPEG ou PNG",
    )
    expect(mensagemDaFalha(new FalhaDaEntrada("grande-demais", 413), "documento")).toBe(
      "Escolha um arquivo de até 10 MB.",
    )
    expect(mensagemDaFalha(new FalhaDaEntrada("cpf-invalido", 400), "cpf")).toBe(
      "CPF inválido. Confira os dígitos.",
    )
  })
})

describe("estado visual da falha", () => {
  it("reconhece 401, 403, 404, 503 e rede", () => {
    expect(estadoDaFalha(new FalhaDaApi("sem-sessao", 401))).toBe("sem-permissao")
    expect(estadoDaFalha(new FalhaDaApi("recusado", 403))).toBe("sem-permissao")
    expect(estadoDaFalha(new FalhaDaApi("nao-encontrado", 404))).toBe("indisponivel")
    expect(estadoDaFalha(new FalhaDaApi("indisponivel", 503))).toBe("erro")
    expect(estadoDaFalha(new FalhaDaApi("rede", 0))).toBe("sem-conexao")
    expect(estadoDaFalha(new FalhaDaEntrada("sem-sessao", 401))).toBe("sem-permissao")
    expect(estadoDaFalha(new FalhaDaEntrada("rede", 0))).toBe("sem-conexao")
    expect(estadoDaFalha(new Error("x"))).toBe("erro")
  })

  it("a tela lê erro, sem permissão, sem conexão, carregando e dados na ordem certa", () => {
    expect(
      telaDaLeitura({ data: undefined, isError: false, error: null, fetchStatus: "fetching" }),
    ).toBe("carregando")
    expect(
      telaDaLeitura({ data: undefined, isError: false, error: null, fetchStatus: "paused" }),
    ).toBe("sem-conexao")
    expect(
      telaDaLeitura({
        data: undefined,
        isError: true,
        error: new FalhaDaApi("recusado", 403),
        fetchStatus: "idle",
      }),
    ).toBe("sem-permissao")
    expect(
      telaDaLeitura({
        data: undefined,
        isError: true,
        error: new FalhaDaApi("indisponivel", 503),
        fetchStatus: "idle",
      }),
    ).toBe("erro")
    expect(
      telaDaLeitura({
        data: { nome: "Ana" },
        isError: true,
        error: new FalhaDaApi("indisponivel", 503),
        fetchStatus: "idle",
      }),
    ).toBe("dados")
    expect(
      telaDaLeitura({
        data: { nome: "Ana" },
        isError: true,
        error: new FalhaDaApi("recusado", 403),
        fetchStatus: "idle",
      }),
    ).toBe("sem-permissao")
  })

  it("consulta pausada sem dado é sem conexão; com dado, não", () => {
    expect(pausadaSemDado({ fetchStatus: "paused", data: undefined })).toBe(true)
    expect(pausadaSemDado({ fetchStatus: "paused", data: { ok: true } })).toBe(false)
  })

  it("a saída do sem permissão não é a mesma tela: 401 entra, 403 vai ao Início", () => {
    expect(saidaDePermissao(new FalhaDaApi("sem-sessao", 401))).toEqual({
      rotulo: "Entrar",
      caminho: "/entrar",
    })
    expect(saidaDePermissao(new FalhaDaApi("recusado", 403))).toEqual({
      rotulo: "Ir para o Início",
      caminho: "/",
    })
    expect(saidaDePermissao(new Error("x"))).toEqual({
      rotulo: "Ir para o Início",
      caminho: "/",
    })
  })
})
