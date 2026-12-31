import { afterEach, describe, expect, it, vi } from "vitest"
import type { PreferenciasDeAviso } from "@/lib/dados/avisos"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import type { ClienteDeCache } from "@/src/sessao/cache"
import {
  tentarConfirmarCpf,
  tentarDesbloquear,
  tentarEnviarConvite,
  tentarEnviarDocumento,
  tentarRevogarConvite,
  tentarSairDaConta,
  tentarSalvarAfilicao,
  tentarSalvarPreferencias,
} from "@/src/voce/envio"
import { mensagemDaFalha } from "@/src/voce/falha"

const ESCOPO = "a".repeat(32)
const AFILIACAO = {
  armedForce: "marinha",
  om: "1º Distrito Naval",
  armedForceVisible: false,
  omVisible: true,
}
const CONVITE = {
  id: "c1",
  emailMascarado: "jo***@gm***.com",
  criadoEm: "2026-12-23T12:00:00.000Z",
  expiraEm: "2026-12-30T12:00:00.000Z",
}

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

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("convite de família", () => {
  it("envia o e-mail pelo POST e devolve o convite gravado", async () => {
    const buscar = vi.fn(
      async () => new Response(JSON.stringify({ convite: CONVITE }), { status: 201 }),
    )
    vi.stubGlobal("fetch", buscar)
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "familia", "convite"))
    const resultado = await tentarEnviarConvite({
      guarda,
      email: "  joao@exemplo.com ",
      mensagem: (falha) => mensagemDaFalha(falha, "convite"),
    })
    expect(resultado).toEqual({ tipo: "enviado", valor: CONVITE })
    const chamada = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(chamada[0]).toBe("/api/app/voce/familia")
    expect(chamada[1].method).toBe("POST")
    expect(JSON.parse(String(chamada[1].body))).toEqual({ email: "joao@exemplo.com" })
  })

  it("403 de nível 2 na família explica a verificação, e 409 mantém a frase do servidor", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ erro: "nivel-dois-necessario" }), { status: 403 }),
      ),
    )
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "familia", "convite-nivel"))
    const nivel = await tentarEnviarConvite({
      guarda,
      email: "joao@exemplo.com",
      mensagem: (falha) => mensagemDaFalha(falha, "convite"),
    })
    expect(nivel.tipo).toBe("falha")
    if (nivel.tipo === "falha") expect(nivel.mensagem).toContain("verificação de documento")

    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              erro: "teto-de-convites",
              mensagem: "Máximo de 5 convites ativos. Revogue um antes de enviar outro.",
            }),
            { status: 409 },
          ),
      ),
    )
    const guarda2 = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "familia", "convite-teto"))
    const teto = await tentarEnviarConvite({
      guarda: guarda2,
      email: "joao@exemplo.com",
      mensagem: (falha) => mensagemDaFalha(falha, "convite"),
    })
    expect(teto).toEqual({
      tipo: "falha",
      mensagem: "Máximo de 5 convites ativos. Revogue um antes de enviar outro.",
    })
  })

  it("toque duplo no convite envia uma vez só", async () => {
    let resolver: (resposta: Response) => void = () => {}
    const buscar = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolver = resolve
        }),
    )
    vi.stubGlobal("fetch", buscar)
    const chave = chaveDeEnvio(ESCOPO, "familia", "convite-duplo")
    const primeiro = tentarEnviarConvite({
      guarda: criarGuardaDeEnvio(chave),
      email: "joao@exemplo.com",
      mensagem: (falha) => mensagemDaFalha(falha, "convite"),
    })
    const segundo = await tentarEnviarConvite({
      guarda: criarGuardaDeEnvio(chave),
      email: "joao@exemplo.com",
      mensagem: (falha) => mensagemDaFalha(falha, "convite"),
    })
    expect(segundo).toEqual({ tipo: "ignorado" })
    expect(buscar).toHaveBeenCalledTimes(1)
    resolver(new Response(JSON.stringify({ convite: CONVITE }), { status: 201 }))
    expect((await primeiro).tipo).toBe("enviado")
  })

  it("revogar o convite manda DELETE no id e não confirma sem a resposta do servidor", async () => {
    const buscar = vi.fn(
      async () => new Response(JSON.stringify({ removido: true }), { status: 200 }),
    )
    vi.stubGlobal("fetch", buscar)
    const resultado = await tentarRevogarConvite({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "familia", "revogar-ok")),
      id: "c1",
      mensagem: (falha) => mensagemDaFalha(falha, "revogar-convite"),
    })
    expect(resultado).toEqual({ tipo: "enviado", valor: undefined })
    const chamada = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(chamada[0]).toBe("/api/app/voce/familia/c1")
    expect(chamada[1].method).toBe("DELETE")

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ removido: false }), { status: 200 })),
    )
    const falha = await tentarRevogarConvite({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "familia", "revogar-falha")),
      id: "c1",
      mensagem: (falha) => mensagemDaFalha(falha, "revogar-convite"),
    })
    expect(falha.tipo).toBe("falha")
  })
})

describe("preferências de aviso", () => {
  it("grava o conjunto inteiro pelo PATCH e devolve o estado gravado", async () => {
    const gravadas: PreferenciasDeAviso = { ...preferencias(), events: true, silencio: true }
    const buscar = vi.fn(
      async () => new Response(JSON.stringify({ preferencias: gravadas }), { status: 200 }),
    )
    vi.stubGlobal("fetch", buscar)
    const resultado = await tentarSalvarPreferencias({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "preferencias")),
      preferencias: gravadas,
      mensagem: (falha) => mensagemDaFalha(falha, "preferencias"),
    })
    expect(resultado).toEqual({ tipo: "enviado", valor: gravadas })
    const chamada = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(chamada[0]).toBe("/api/app/avisos/preferencias")
    expect(chamada[1].method).toBe("PATCH")
    expect(JSON.parse(String(chamada[1].body))).toMatchObject({
      comments: true,
      events: true,
      productNews: false,
      convites: true,
      silencio: true,
      procura: true,
      procuraNoCelular: false,
      lembretes: true,
      lembretesNoCelular: false,
      resumoCidade: "off",
      channels: gravadas.channels,
    })
  })

  it("503 nas preferências devolve falha e libera a trava", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify({ erro: "escrita-indisponivel" }), { status: 503 }),
      ),
    )
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "preferencias", "503"))
    const resultado = await tentarSalvarPreferencias({
      guarda,
      preferencias: preferencias(),
      mensagem: (falha) => mensagemDaFalha(falha, "preferencias"),
    })
    expect(resultado).toEqual({
      tipo: "falha",
      mensagem: "O serviço está indisponível agora. Tente de novo em instantes.",
    })
    expect(guarda.ocupado()).toBe(false)
  })
})

describe("Força e OM, bloqueios e sessão", () => {
  it("salva a afiliação pelo PUT e devolve o estado gravado", async () => {
    const buscar = vi.fn(
      async () => new Response(JSON.stringify({ afiliacao: AFILIACAO }), { status: 200 }),
    )
    vi.stubGlobal("fetch", buscar)
    const resultado = await tentarSalvarAfilicao({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "afiliacao")),
      dados: AFILIACAO,
      mensagem: (falha) => mensagemDaFalha(falha, "salvar-afiliacao"),
    })
    expect(resultado).toEqual({
      tipo: "enviado",
      valor: AFILIACAO,
    })
    const chamada = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(chamada[0]).toBe("/api/app/voce/afiliacao")
    expect(chamada[1].method).toBe("PUT")
    expect(JSON.parse(String(chamada[1].body))).toEqual(AFILIACAO)
  })

  it("a OM com CPF é recusada pelo servidor com a frase dele", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              erro: "dados-invalidos",
              mensagem: "Confira a Força Armada e a unidade informadas.",
            }),
            { status: 400 },
          ),
      ),
    )
    const resultado = await tentarSalvarAfilicao({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "afiliacao", "cpf")),
      dados: { ...AFILIACAO, armedForce: null, om: "52998224725" },
      mensagem: (falha) => mensagemDaFalha(falha, "salvar-afiliacao"),
    })
    expect(resultado).toEqual({
      tipo: "falha",
      mensagem: "Confira a Força Armada e a unidade informadas.",
    })
  })

  it("desbloqueia pelo DELETE no id e falha quando o servidor não confirma", async () => {
    const buscar = vi.fn(
      async () => new Response(JSON.stringify({ removido: true }), { status: 200 }),
    )
    vi.stubGlobal("fetch", buscar)
    const ok = await tentarDesbloquear({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "bloqueados", "ok")),
      id: "u1",
      mensagem: (falha) => mensagemDaFalha(falha, "desbloquear"),
    })
    expect(ok.tipo).toBe("enviado")
    const chamada = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(chamada[0]).toBe("/api/app/voce/bloqueados/u1")
    expect(chamada[1].method).toBe("DELETE")

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ removido: false }), { status: 200 })),
    )
    const falha = await tentarDesbloquear({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "bloqueados", "falha")),
      id: "u1",
      mensagem: (falha) => mensagemDaFalha(falha, "desbloquear"),
    })
    expect(falha.tipo).toBe("falha")
  })

  it("sair limpa o cache no sucesso; 503 não finge saída e só relê a sessão", async () => {
    const cliente = {
      cancelQueries: vi.fn(async () => undefined),
      removeQueries: vi.fn(async () => undefined),
      resetQueries: vi.fn(async () => undefined),
      invalidateQueries: vi.fn(async () => undefined),
      clear: vi.fn(),
    } as unknown as ClienteDeCache
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })),
    )
    const ok = await tentarSairDaConta({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "sair")),
      cliente,
      mensagem: (falha) => mensagemDaFalha(falha, "sair"),
    })
    expect(ok.tipo).toBe("enviado")
    expect(cliente.removeQueries).toHaveBeenCalled()
    expect(cliente.invalidateQueries).not.toHaveBeenCalled()

    const clienteFalha = {
      cancelQueries: vi.fn(async () => undefined),
      removeQueries: vi.fn(async () => undefined),
      resetQueries: vi.fn(async () => undefined),
      invalidateQueries: vi.fn(async () => undefined),
      clear: vi.fn(),
    } as unknown as ClienteDeCache
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify({ erro: "saida-indisponivel" }), { status: 503 }),
      ),
    )
    const falha = await tentarSairDaConta({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "sair-503")),
      cliente: clienteFalha,
      mensagem: (falha) => mensagemDaFalha(falha, "sair"),
    })
    expect(falha.tipo).toBe("falha")
    expect(clienteFalha.invalidateQueries).toHaveBeenCalled()
    expect(clienteFalha.removeQueries).not.toHaveBeenCalled()
    expect(clienteFalha.resetQueries).not.toHaveBeenCalled()
  })
})

describe("verificação: CPF e documento", () => {
  it("confirma o CPF pelo corpo, só com os dígitos", async () => {
    const buscar = vi.fn(
      async () =>
        new Response(JSON.stringify({ outcome: { status: "verified" } }), { status: 200 }),
    )
    vi.stubGlobal("fetch", buscar)
    const resultado = await tentarConfirmarCpf({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "verificacao", "cpf")),
      cpf: "529.982.247-25",
      mensagem: (falha) => mensagemDaFalha(falha, "cpf"),
    })
    expect(resultado).toEqual({ tipo: "enviado", valor: { status: "verified" } })
    const chamada = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(chamada[0]).toBe("/api/app/entry/cpf")
    expect(chamada[1].method).toBe("POST")
    expect(JSON.parse(String(chamada[1].body))).toEqual({ cpf: "52998224725" })
    expect(String(chamada[0])).not.toContain("529")
  })

  it("CPF inválido nunca chega à rede", async () => {
    const buscar = vi.fn()
    vi.stubGlobal("fetch", buscar)
    const resultado = await tentarConfirmarCpf({
      guarda: criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "verificacao", "cpf-invalido")),
      cpf: "1".repeat(11),
      mensagem: (falha) => mensagemDaFalha(falha, "cpf"),
    })
    expect(resultado.tipo).toBe("falha")
    if (resultado.tipo === "falha")
      expect(resultado.mensagem).toBe("CPF inválido. Confira os dígitos.")
    expect(buscar).not.toHaveBeenCalled()
  })

  it("envia o documento em multipart e o toque duplo manda uma vez só", async () => {
    let resolver: (resposta: Response) => void = () => {}
    const buscar = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolver = resolve
        }),
    )
    vi.stubGlobal("fetch", buscar)
    const arquivo = new File([new Uint8Array(10)], "doc.pdf", { type: "application/pdf" })
    const chave = chaveDeEnvio(ESCOPO, "verificacao", "documento")
    const primeiro = tentarEnviarDocumento({
      guarda: criarGuardaDeEnvio(chave),
      arquivo,
      mensagem: (falha) => mensagemDaFalha(falha, "documento"),
    })
    const segundo = await tentarEnviarDocumento({
      guarda: criarGuardaDeEnvio(chave),
      arquivo,
      mensagem: (falha) => mensagemDaFalha(falha, "documento"),
    })
    expect(segundo).toEqual({ tipo: "ignorado" })
    expect(buscar).toHaveBeenCalledTimes(1)
    resolver(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    expect((await primeiro).tipo).toBe("enviado")
    const chamada = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(chamada[0]).toBe("/api/app/entry/document")
    expect(chamada[1].method).toBe("POST")
    expect(chamada[1].body).toBeInstanceOf(FormData)
  })

  it("documento recusado explica o formato e mantém o envio possível de novo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ erro: "documento-recusado", motivo: "x" }), {
            status: 400,
          }),
      ),
    )
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "verificacao", "documento-400"))
    const resultado = await tentarEnviarDocumento({
      guarda,
      arquivo: new File([new Uint8Array(10)], "doc.pdf", { type: "application/pdf" }),
      mensagem: (falha) => mensagemDaFalha(falha, "documento"),
    })
    expect(resultado).toEqual({
      tipo: "falha",
      mensagem: "O arquivo não foi aceito. Envie um PDF, JPEG ou PNG de até 10 MB.",
    })
    expect(guarda.ocupado()).toBe(false)
  })
})
