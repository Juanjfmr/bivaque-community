import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi, preservarReciboDeExclusao } from "@/lib/api/cliente"
import { pedirExclusao } from "@/lib/dados/voce"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import {
  chaveDaTelaDeExclusao,
  falhaIncertaNaExclusao,
  PALAVRA_DA_EXCLUSAO,
  palavraConfirmaExclusao,
  pedirExclusaoComGuarda,
} from "@/src/voce/exclusao"
import { mensagemDaFalha, mensagemDaFalhaDaExclusao } from "@/src/voce/falha"
import { dataPorExtenso, textoDoPrazoDeExclusao } from "@/src/voce/formato"

const ESCOPO = "a".repeat(32)
const CONTA_A = "a".repeat(32)
const CONTA_B = "b".repeat(32)
const PEDIDO = {
  pedido: { solicitadoEm: "2026-12-23T12:00:00.000Z", prazoEm: "2027-01-07T12:00:00.000Z" },
  pendente: true,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("confirmação da exclusão", () => {
  it("a palavra APAGAR é a única que confirma; vazia ou torta cancela", () => {
    expect(PALAVRA_DA_EXCLUSAO).toBe("APAGAR")
    expect(palavraConfirmaExclusao("APAGAR")).toBe(true)
    expect(palavraConfirmaExclusao("  apagar ")).toBe(true)
    expect(palavraConfirmaExclusao("")).toBe(false)
    expect(palavraConfirmaExclusao("APAGA")).toBe(false)
    expect(palavraConfirmaExclusao("APAGAR ")).toBe(true)
    expect(palavraConfirmaExclusao("apagar tudo")).toBe(false)
  })

  it("exclusão cancelada (palavra incompleta) não chama o servidor", async () => {
    const pedir = vi.fn(async () => PEDIDO)
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "exclusao"))
    const resultado = await pedirExclusaoComGuarda({
      guarda,
      palavra: "apaga",
      pedir,
      mensagem: (falha) => mensagemDaFalha(falha, "exclusao"),
    })
    expect(resultado).toEqual({ tipo: "cancelada" })
    expect(pedir).not.toHaveBeenCalled()
    expect(guarda.ocupado()).toBe(false)
  })

  it("registra uma vez só; o segundo toque em curso é ignorado", async () => {
    let resolver: (valor: typeof PEDIDO) => void = () => {}
    const pedir = vi.fn(
      () =>
        new Promise<typeof PEDIDO>((resolve) => {
          resolver = resolve
        }),
    )
    const chave = chaveDeEnvio(ESCOPO, "exclusao")
    const guarda = criarGuardaDeEnvio(chave)
    const outraTela = criarGuardaDeEnvio(chave)
    const primeiro = pedirExclusaoComGuarda({
      guarda,
      palavra: "apagar",
      pedir,
      mensagem: (falha) => mensagemDaFalha(falha, "exclusao"),
    })
    const segundo = await pedirExclusaoComGuarda({
      guarda: outraTela,
      palavra: "APAGAR",
      pedir,
      mensagem: (falha) => mensagemDaFalha(falha, "exclusao"),
    })
    expect(segundo).toEqual({ tipo: "ignorada" })
    expect(pedir).toHaveBeenCalledTimes(1)
    resolver(PEDIDO)
    expect(await primeiro).toEqual({ tipo: "registrada", pedido: PEDIDO })
  })

  it("503 deixa o resultado incerto e orienta o canal de ajuda", async () => {
    const pedir = vi.fn(async () => {
      throw new FalhaDaApi("indisponivel", 503)
    })
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "exclusao-503"))
    const resultado = await pedirExclusaoComGuarda({
      guarda,
      palavra: "APAGAR",
      pedir,
      mensagem: (falha, incerta) => mensagemDaFalhaDaExclusao(falha, incerta),
    })
    expect(resultado).toEqual({
      tipo: "falha",
      incerta: true,
      mensagem:
        "Não foi possível confirmar se o pedido de exclusão foi registrado. Procure o canal de ajuda do Bivaque antes de tentar de novo.",
    })
    expect(guarda.ocupado()).toBe(false)
  })

  it("401 depois de um envio incerto também não confirma o registro", async () => {
    const falha = new FalhaDaApi("sem-sessao", 401)
    expect(falhaIncertaNaExclusao(falha, false)).toBe(false)
    expect(falhaIncertaNaExclusao(falha, true)).toBe(true)
    expect(mensagemDaFalhaDaExclusao(falha, true)).toContain("Não foi possível confirmar")
    expect(mensagemDaFalhaDaExclusao(falha, true)).toContain("canal de ajuda")
  })

  it("recusa clara continua dizendo que o pedido não foi registrado", () => {
    for (const [status, codigo] of [
      [400, "invalido"],
      [403, "recusado"],
      [409, "conflito"],
      [429, "limite"],
    ] as const) {
      const falha = new FalhaDaApi(codigo, status)
      expect(falhaIncertaNaExclusao(falha, true)).toBe(false)
      expect(mensagemDaFalhaDaExclusao(falha, false)).toContain("não foi registrado")
    }
  })

  it("estado da exclusão remonta ao trocar de conta e o comprovante sobrevive à sessão encerrada", () => {
    expect(chaveDaTelaDeExclusao(null, null)).toBe("visitante")
    expect(chaveDaTelaDeExclusao(CONTA_A, null)).toBe(CONTA_A)
    expect(chaveDaTelaDeExclusao(CONTA_B, CONTA_A)).toBe(CONTA_B)
    expect(chaveDaTelaDeExclusao(null, CONTA_A)).toBe(CONTA_A)
  })

  it("401 na tela de exclusão com recibo ativo não redireciona para a entrada", async () => {
    const assign = vi.fn()
    vi.stubGlobal("window", {
      location: {
        pathname: "/app/apagar-conta",
        search: "",
        origin: "https://local.invalid",
        assign,
      },
    })
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ erro: "sem-sessao" }), { status: 401 })),
    )
    const controlador = new AbortController()
    preservarReciboDeExclusao(controlador.signal)
    await expect(pedirExclusao()).rejects.toMatchObject({ status: 401 })
    expect(assign).not.toHaveBeenCalled()

    controlador.abort()
    await expect(pedirExclusao()).rejects.toMatchObject({ status: 401 })
    expect(assign).toHaveBeenCalledTimes(1)
  })

  it("pede pela rota real e devolve o prazo que o servidor mandou", async () => {
    const buscar = vi.fn(async () => new Response(JSON.stringify(PEDIDO), { status: 200 }))
    vi.stubGlobal("fetch", buscar)
    const pedido = await pedirExclusao()
    const chamada = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(chamada[0]).toBe("/api/app/voce/apagar-conta")
    expect(chamada[1].method).toBe("POST")
    expect(pedido.pedido.prazoEm).toBe("2027-01-07T12:00:00.000Z")
    expect(textoDoPrazoDeExclusao(pedido.pedido.prazoEm)).toBe(
      "Seu pedido de exclusão foi registrado. Sua conta será apagada em 7 de janeiro de 2027.",
    )
  })
})

describe("datas e prazos por extenso", () => {
  it("data de calendário não pula o dia por fuso", () => {
    expect(dataPorExtenso("2026-12-23")).toBe("23 de dezembro de 2026")
    expect(dataPorExtenso("2027-01-07T12:00:00.000Z")).toContain("2027")
  })

  it("sem data do servidor, não inventa prazo", () => {
    expect(dataPorExtenso(null)).toBeNull()
    expect(dataPorExtenso("qualquer")).toBeNull()
    expect(textoDoPrazoDeExclusao(null)).toBe("Seu pedido de exclusão foi registrado.")
  })
})
