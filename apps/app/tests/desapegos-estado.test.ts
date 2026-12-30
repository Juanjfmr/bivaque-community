import { describe, expect, it } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  acoesDoDono,
  anuncioEncerradoParaOutro,
  descricaoDoEncerrado,
  enderecoDoDetalhe,
  momentoDoJaVendeu,
  rotuloDaAcaoDeVenda,
  rotuloDaSituacao,
  rotuloDoPreco,
  textoDaAcaoConcluida,
  tituloDoEncerrado,
} from "@/src/desapegos/anuncio"
import { rotuloDaCategoria, rotuloDaCondicao, rotuloDoPagamento } from "@/src/desapegos/catalogo"
import { conversasDisponiveis, mostraInteresse } from "@/src/desapegos/conversa"
import {
  dataDeCalendarioValida,
  hojeEmDataLocal,
  rotuloDaDisponibilidade,
} from "@/src/desapegos/datas"
import {
  acaoDePermissao,
  escondeDadosPorPermissao,
  estadoDaFalha,
  mensagemDaFalha,
  telaDaLeitura,
} from "@/src/desapegos/estado"

describe("mensagens e estados de falha", () => {
  it("401, 403, 404, rede, 429 e 503 viram frase de tela", () => {
    expect(mensagemDaFalha(new FalhaDaApi("sem-sessao", 401), "lista")).toBe(
      "Sua sessão expirou. Entre de novo para continuar.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("recusado", 403), "lista")).toBe(
      "Sua conta não pode fazer isso agora.",
    )
    expect(
      mensagemDaFalha(new FalhaDaApi("recusado", 403, "nivel-dois-necessario"), "publicar"),
    ).toContain("verificação de documento")
    expect(
      mensagemDaFalha(new FalhaDaApi("recusado", 403, "nivel-dois-necessario"), "editar"),
    ).toContain("sem mudar as fotos")
    expect(
      mensagemDaFalha(new FalhaDaApi("recusado", 403, "nivel-dois-necessario"), "situacao"),
    ).toContain("verificação de documento")
    expect(mensagemDaFalha(new FalhaDaApi("nao-encontrado", 404), "anuncio")).toBe(
      "Este anúncio não está mais disponível.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("limite", 429), "salvar")).toBe(
      "Muitas tentativas seguidas. Espere um pouco.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("rede", 0), "lista")).toBe(
      "Sem conexão. Confira a internet e tente de novo.",
    )
    expect(
      mensagemDaFalha(new FalhaDaApi("recusado", 403, "outro", "Recusa própria."), "interesse"),
    ).toBe("Recusa própria.")
    expect(mensagemDaFalha(new Error("x"), "publicar")).toBe(
      "Não foi possível publicar o anúncio. Seu texto continua aqui.",
    )
  })

  it("classifica a leitura sem apagar dado protegido", () => {
    const semSessao = new FalhaDaApi("sem-sessao", 401)
    const recusado = new FalhaDaApi("recusado", 403)
    const naoEncontrado = new FalhaDaApi("nao-encontrado", 404)
    const rede = new FalhaDaApi("rede", 0)
    expect(estadoDaFalha(semSessao)).toBe("sem-permissao")
    expect(estadoDaFalha(recusado)).toBe("sem-permissao")
    expect(estadoDaFalha(naoEncontrado)).toBe("indisponivel")
    expect(estadoDaFalha(rede)).toBe("sem-conexao")
    expect(estadoDaFalha(new Error("x"))).toBe("erro")
    expect(escondeDadosPorPermissao({ isError: true, error: semSessao })).toBe(true)
    expect(escondeDadosPorPermissao({ isError: true, error: naoEncontrado })).toBe(false)
    expect(
      telaDaLeitura({ isError: true, error: naoEncontrado, data: undefined, fetchStatus: "idle" }),
    ).toBe("indisponivel")
    expect(
      telaDaLeitura({ isError: true, error: semSessao, data: { id: "a1" }, fetchStatus: "idle" }),
    ).toBe("sem-permissao")
    expect(
      telaDaLeitura({ isError: true, error: rede, data: undefined, fetchStatus: "idle" }),
    ).toBe("sem-conexao")
    expect(
      telaDaLeitura({
        isError: true,
        error: new Error("x"),
        data: { id: "a1" },
        fetchStatus: "idle",
      }),
    ).toBe("dados")
    expect(
      telaDaLeitura({ isError: false, error: null, data: undefined, fetchStatus: "paused" }),
    ).toBe("sem-conexao")
    expect(
      telaDaLeitura({ isError: false, error: null, data: undefined, fetchStatus: "fetching" }),
    ).toBe("carregando")
    expect(
      telaDaLeitura({ isError: false, error: null, data: { id: "a1" }, fetchStatus: "idle" }),
    ).toBe("dados")
  })

  it("o 401 oferece entrar e o 403 oferece um próximo passo real", () => {
    expect(acaoDePermissao(new FalhaDaApi("sem-sessao", 401))).toBe("entrar")
    expect(acaoDePermissao(new FalhaDaApi("recusado", 403))).toBe("negocios")
    expect(acaoDePermissao(new Error("x"))).toBe("negocios")
  })
})

describe("preço, situação e encerramento", () => {
  it("zero aparece como Doação e vendido de zero como Doado", () => {
    expect(rotuloDoPreco(0)).toBe("Doação")
    expect(rotuloDoPreco(null)).toBe("A combinar")
    expect(rotuloDoPreco(65000).replace(/\u00a0/g, " ")).toBe("R$ 650")
    expect(rotuloDoPreco(65050).replace(/\u00a0/g, " ")).toBe("R$ 650,50")
    expect(rotuloDaSituacao({ status: "sold", precoCents: 0 })).toBe("Doado")
    expect(rotuloDaSituacao({ status: "sold", precoCents: 65000 })).toBe("Vendido")
    expect(rotuloDaSituacao({ status: "paused", precoCents: 0 })).toBe("Pausado")
    expect(rotuloDaSituacao({ status: "active", precoCents: 0 })).toBeNull()
    expect(rotuloDaAcaoDeVenda({ precoCents: 0 })).toBe("Já doei")
    expect(rotuloDaAcaoDeVenda({ precoCents: 100 })).toBe("Já vendi")
    expect(textoDaAcaoConcluida("sell", 0)).toBe("Anúncio marcado como doado.")
    expect(textoDaAcaoConcluida("sell", 100)).toBe("Anúncio marcado como vendido.")
    expect(textoDaAcaoConcluida("pause", 0)).toBe("Anúncio pausado.")
    expect(textoDaAcaoConcluida("reactivate", 0)).toBe("Anúncio reativado.")
  })

  it("o dono só recebe as transições que o servidor aceita", () => {
    expect(acoesDoDono("active")).toEqual(["pause", "sell"])
    expect(acoesDoDono("paused")).toEqual(["reactivate"])
    expect(acoesDoDono("reserved")).toEqual(["reactivate", "sell"])
    expect(acoesDoDono("sold")).toEqual(["reactivate"])
    expect(acoesDoDono("closed")).toEqual([])
    expect(acoesDoDono("draft")).toEqual([])
  })

  it("quem não é dono vê saída própria para vendido, doado e pausado", () => {
    expect(anuncioEncerradoParaOutro({ status: "active", meu: false })).toBe(false)
    expect(anuncioEncerradoParaOutro({ status: "active", meu: true })).toBe(false)
    expect(anuncioEncerradoParaOutro({ status: "sold", meu: true })).toBe(false)
    expect(anuncioEncerradoParaOutro({ status: "sold", meu: false })).toBe(true)
    expect(tituloDoEncerrado({ status: "sold", precoCents: 0 })).toBe("Este item já foi doado")
    expect(tituloDoEncerrado({ status: "sold", precoCents: 200 })).toBe("Este item já foi vendido")
    expect(tituloDoEncerrado({ status: "paused", precoCents: 200 })).toBe("Anúncio pausado")
    expect(descricaoDoEncerrado({ status: "sold", precoCents: 0 })).toContain("doado")
    expect(descricaoDoEncerrado({ status: "sold", precoCents: 200 })).toContain("vendido")
  })

  it("prazo vencido sai para os outros e só o ativo é perguntado", () => {
    const vencido = { status: "active", precoCents: 200, naListaAte: "2020-01-01" }
    expect(anuncioEncerradoParaOutro({ ...vencido, meu: false })).toBe(true)
    expect(anuncioEncerradoParaOutro({ ...vencido, meu: true })).toBe(false)
    expect(tituloDoEncerrado(vencido)).toBe("O prazo deste anúncio terminou")
    expect(rotuloDaSituacao(vencido)).toBe("Prazo terminou")
    expect(rotuloDaSituacao({ ...vencido, status: "sold" })).toBe("Vendido")
  })

  it("a pergunta Já vendeu? respeita o prazo, o fim próximo e os dias parado", () => {
    const agora = new Date(2026, 11, 20, 12)
    const ha = (dias: number) => new Date(agora.getTime() - dias * 86_400_000).toISOString()
    const pergunta = (naListaAte: string | null, dias: number, status = "active") =>
      momentoDoJaVendeu({ status, naListaAte, mexidoEm: ha(dias) }, agora)
    expect(pergunta("2026-12-19", 0)).toEqual({ caso: "saiu" })
    expect(pergunta("2026-12-22", 3)).toEqual({ caso: "acaba", ate: "2026-12-22" })
    expect(pergunta("2026-12-22", 1)).toBeNull()
    expect(pergunta("2027-01-10", 10)).toEqual({ caso: "parado", dias: 10 })
    expect(pergunta("2027-01-10", 9)).toBeNull()
    expect(pergunta("2026-12-19", 30, "sold")).toBeNull()
  })

  it("pagamento: doação, a combinar e as três formas", () => {
    expect(rotuloDoPagamento("pix", 0)).toBe("Doação")
    expect(rotuloDoPagamento(null, 200)).toBe("A combinar")
    expect(rotuloDoPagamento("pix_cash_or_card", 200)).toBe("Pix, dinheiro ou cartão")
  })

  it("disponibilidade passada vira Prazo terminou sem mexer na situação", () => {
    expect(rotuloDaDisponibilidade(null, "2026-12-23")).toBe("A combinar")
    expect(rotuloDaDisponibilidade("2026-12-22", "2026-12-23")).toBe("Prazo terminou")
    expect(rotuloDaDisponibilidade("2026-12-23", "2026-12-23")).toContain("Até")
    expect(rotuloDaDisponibilidade("2026-12-30", "2026-12-23")).toContain("Até")
    expect(rotuloDaDisponibilidade("data torta", "2026-12-23")).toBe("A combinar")
    expect(dataDeCalendarioValida("2026-12-23")).toBe(true)
    expect(dataDeCalendarioValida("2026-02-30")).toBe(false)
    expect(dataDeCalendarioValida("23/12/2026")).toBe(false)
    expect(hojeEmDataLocal(new Date(2026, 11, 23, 23, 59))).toBe("2026-12-23")
  })

  it("catálogo traduz as chaves fechadas", () => {
    expect(rotuloDaCategoria("casa_moveis")).toBe("Casa e móveis")
    expect(rotuloDaCategoria("outros")).toBe("Outros")
    expect(rotuloDaCategoria("inexistente")).toBeNull()
    expect(rotuloDaCondicao("new")).toBe("Novo")
    expect(rotuloDaCondicao("used")).toBe("Usado, bom estado")
    expect(rotuloDaCondicao(null)).toBeNull()
  })

  it("com tela de conversas, o detalhe mostra interesse só para quem não é o dono", () => {
    expect(conversasDisponiveis).toBe(true)
    expect(mostraInteresse(false)).toBe(true)
    expect(mostraInteresse(true)).toBe(false)
    expect(mostraInteresse(false, false)).toBe(false)
    expect(mostraInteresse(true, true)).toBe(false)
  })

  it("mostra o endereço só quando o servidor o devolve", () => {
    expect(enderecoDoDetalhe(null)).toBeNull()
    expect(enderecoDoDetalhe("   ")).toBeNull()
    expect(enderecoDoDetalhe(" Rua X, 100 ")).toBe("Rua X, 100")
  })
})
