import { afterEach, describe, expect, it, vi } from "vitest"
import {
  confirmarCodigoFuncional,
  pedirCodigoFuncional,
  textoDaEspera,
} from "@/src/voce/email-funcional"

const EMAIL = "nome.teste@fab.mil.br"

function responder(corpo: unknown, status = 200) {
  const buscar = vi.fn(async () => new Response(JSON.stringify(corpo), { status }))
  vi.stubGlobal("fetch", buscar)
  return buscar
}

function chamada(buscar: ReturnType<typeof responder>) {
  return buscar.mock.calls[0] as unknown as [string, RequestInit]
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("pedido do código no e-mail funcional", () => {
  it("manda o endereço só no corpo do POST, com o cabeçalho do app, e devolve a espera", async () => {
    const buscar = responder({ enviado: true, reenviarEm: 60 })
    expect(await pedirCodigoFuncional(`  ${EMAIL} `)).toEqual({ estado: "enviado", reenviarEm: 60 })
    const [caminho, init] = chamada(buscar)
    expect(caminho).toBe("/api/app/entry/work-email")
    expect(init.method).toBe("POST")
    expect(new Headers(init.headers).get("x-bivaque-app")).toBe("bivaque-spa")
    expect(JSON.parse(String(init.body))).toEqual({ email: EMAIL })
  })

  it.each([
    [400, { erro: "email-invalido" }, "Confira o e-mail"],
    [400, { erro: "dominio-nao-aceito", motivo: "Use um e-mail da Força." }, "e-mail da Força"],
    [400, { erro: "dominio-nao-aceito" }, "fab.mil.br"],
    [409, { erro: "conta-familiar" }, "Conta de família"],
    [409, { erro: "nao-elegivel" }, "Confirme seu CPF primeiro"],
    [401, { erro: "sem-sessao" }, "sessão expirou"],
    [403, { erro: "origem-recusada" }, "não pode fazer isso"],
    [503, { erro: "indisponivel" }, "Não foi possível confirmar por e-mail agora"],
    [200, {}, "Não foi possível confirmar por e-mail agora"],
  ])("%i %j é recusa com frase própria", async (status, corpo, trecho) => {
    responder(corpo, status)
    const resultado = await pedirCodigoFuncional(EMAIL)
    expect(resultado.estado).toBe("recusado")
    expect(resultado).toMatchObject({ mensagem: expect.stringContaining(trecho) })
  })

  it("conta já confirmada não é erro: a tela relê a situação", async () => {
    responder({ erro: "ja-confirmado" }, 409)
    expect(await pedirCodigoFuncional(EMAIL)).toEqual({ estado: "ja-confirmado" })
  })

  it("limite usa a espera do servidor; sem ela, um minuto", async () => {
    responder({ erro: "limite", reenviarEm: 2400 }, 429)
    expect(await pedirCodigoFuncional(EMAIL)).toEqual({
      estado: "limite",
      reenviarEm: 2400,
      mensagem: "Muitos pedidos de código. Tente de novo em 40 min.",
    })
    responder({ erro: "limite" }, 429)
    expect(await pedirCodigoFuncional(EMAIL)).toMatchObject({ estado: "limite", reenviarEm: 60 })
  })

  it("sem rede avisa a conexão e não lança", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("falhou")
      }),
    )
    const semRede = { estado: "recusado", mensagem: expect.stringContaining("Sem conexão") }
    expect(await pedirCodigoFuncional(EMAIL)).toEqual(semRede)
    expect(await confirmarCodigoFuncional("123456")).toEqual(semRede)
  })
})

describe("confirmação do código", () => {
  it("manda só o código e confirma com a resposta do servidor", async () => {
    const buscar = responder({ confirmado: true, nivel: 2 })
    expect(await confirmarCodigoFuncional("012345")).toEqual({ estado: "confirmado" })
    const [caminho, init] = chamada(buscar)
    expect(caminho).toBe("/api/app/entry/work-email/confirm")
    expect(JSON.parse(String(init.body))).toEqual({ codigo: "012345" })
  })

  it("código inválido ou vencido pede outro; 503 e 200 sem confirmação nunca confirmam", async () => {
    responder({ erro: "codigo-invalido", motivo: "Código inválido ou vencido. Peça outro." }, 400)
    expect(await confirmarCodigoFuncional("000000")).toEqual({
      estado: "codigo-invalido",
      mensagem: "Código inválido ou vencido. Peça outro.",
    })
    responder({ erro: "indisponivel" }, 503)
    expect((await confirmarCodigoFuncional("000000")).estado).toBe("recusado")
    responder({})
    expect((await confirmarCodigoFuncional("000000")).estado).toBe("recusado")
  })
})

it("a espera sai em segundos, minutos ou horas", () => {
  expect(textoDaEspera(59)).toBe("59 s")
  expect(textoDaEspera(3600)).toBe("60 min")
  expect(textoDaEspera(80_000)).toBe("23 h")
})
