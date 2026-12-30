import { describe, expect, it } from "vitest"
import {
  erroDoArquivoDeDocumento,
  LIMITE_DO_DOCUMENTO,
  nivelValido,
  situacaoDaVerificacao,
} from "@/src/voce/verificacao"

describe("situação da verificação", () => {
  it("nível 2: conta confirmada, sem próximo passo", () => {
    expect(situacaoDaVerificacao(2, "approved")).toMatchObject({
      nivel: 2,
      titulo: "Conta confirmada",
      proximoPasso: null,
      acao: "nenhuma",
    })
  })

  it("nível 1 com documento em análise pede espera e lembra o e-mail funcional", () => {
    const situacao = situacaoDaVerificacao(1, "in_review")
    expect(situacao.titulo).toBe("CPF confirmado")
    expect(situacao.acao).toBe("aguardar")
    expect(situacao.proximoPasso).toContain(
      "Aguarde a análise ou confirme agora pelo e-mail funcional",
    )
  })

  it("nível 1 sem documento ou com documento recusado pede outro documento", () => {
    expect(situacaoDaVerificacao(1, "none").acao).toBe("documento")
    expect(situacaoDaVerificacao(1, "none").proximoPasso).toContain(
      "e-mail funcional ou envie um documento",
    )
    expect(situacaoDaVerificacao(1, undefined).acao).toBe("documento")
    const recusado = situacaoDaVerificacao(1, "needs_replacement")
    expect(recusado.acao).toBe("documento")
    expect(recusado.proximoPasso).toContain("e-mail funcional ou envie outro documento")
  })

  it("nível 0 pede CPF ou documento", () => {
    const situacao = situacaoDaVerificacao(0, undefined)
    expect(situacao.titulo).toBe("Vínculo não confirmado")
    expect(situacao.acao).toBe("cpf")
    expect(situacao.proximoPasso).toContain("CPF")
    expect(situacao.proximoPasso).not.toContain("e-mail funcional")
  })

  it("só 0, 1 e 2 são níveis válidos", () => {
    expect(nivelValido(0)).toBe(true)
    expect(nivelValido(1)).toBe(true)
    expect(nivelValido(2)).toBe(true)
    expect(nivelValido(3)).toBe(false)
    expect(nivelValido("2")).toBe(false)
    expect(nivelValido(null)).toBe(false)
  })
})

describe("arquivo do documento", () => {
  const arquivo = (nome: string, tipo: string, tamanho: number) =>
    new File([new Uint8Array(tamanho)], nome, { type: tipo })

  it("aceita PDF, JPEG e PNG dentro do limite", () => {
    expect(erroDoArquivoDeDocumento(arquivo("doc.pdf", "application/pdf", 1024))).toBeNull()
    expect(erroDoArquivoDeDocumento(arquivo("doc.jpg", "image/jpeg", 1024))).toBeNull()
    expect(erroDoArquivoDeDocumento(arquivo("doc.png", "image/png", 1024))).toBeNull()
  })

  it("recusa ausente, vazio, grande demais e tipo fora da lista", () => {
    expect(erroDoArquivoDeDocumento(undefined)).toBe("Escolha um arquivo para enviar.")
    expect(erroDoArquivoDeDocumento(arquivo("vazio.pdf", "application/pdf", 0))).toContain("vazio")
    expect(
      erroDoArquivoDeDocumento(arquivo("grande.pdf", "application/pdf", LIMITE_DO_DOCUMENTO + 1)),
    ).toBe("Escolha um arquivo de até 10 MB.")
    expect(erroDoArquivoDeDocumento(arquivo("doc.txt", "text/plain", 10))).toBe(
      "Formato inválido. Envie um PDF, JPEG ou PNG.",
    )
  })
})
