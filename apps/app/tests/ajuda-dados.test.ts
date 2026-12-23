import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { enviarPedidoDeAjuda, lerMeusChamados } from "@/lib/dados/ajuda"

const ID = "a1000000-0000-4000-8000-000000000001"
const CHAVE = "11111111-1111-4111-8111-111111111111"

const chamado = {
  id: ID,
  assunto: "defeito",
  texto: "O botão não abre.",
  situacao: "respondido",
  criadoEm: "2026-12-23T12:00:00.000Z",
  respondidoEm: "2026-12-23T13:00:00.000Z",
  resposta: "Pode mandar de novo agora.",
}

function responder(corpo: unknown, status = 200) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(corpo), { status }))
  vi.stubGlobal("fetch", fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

describe("porta da Ajuda: envio", () => {
  it("com conta não manda contato e devolve o id do chamado", async () => {
    const fetch = responder({ id: ID }, 201)
    const resultado = await enviarPedidoDeAjuda({
      assunto: "defeito",
      texto: "O botão não abre.",
      chave: CHAVE,
    })
    expect(resultado).toEqual({ tipo: "conta", id: ID })
    const chamada = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(chamada[0]).toBe("/api/app/ajuda")
    expect(chamada[1].method).toBe("POST")
    expect(JSON.parse(String(chamada[1].body))).toEqual({
      assunto: "defeito",
      texto: "O botão não abre.",
      chave: CHAVE,
    })
  })

  it("sem conta manda o contato e recebe só o ok", async () => {
    const fetch = responder({ ok: true }, 202)
    const resultado = await enviarPedidoDeAjuda({
      assunto: "entrar",
      texto: "Não consigo entrar com o meu e-mail.",
      contato: "(52) 99822-4725",
      chave: CHAVE,
    })
    expect(resultado).toEqual({ tipo: "visitante" })
    const chamada = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(String(chamada[1].body))).toMatchObject({
      contato: "(52) 99822-4725",
      chave: CHAVE,
    })
  })

  it("resposta fora do contrato não vira sucesso", async () => {
    responder({ ok: false }, 202)
    await expect(
      enviarPedidoDeAjuda({ assunto: "outro", texto: "Mensagem de teste.", chave: CHAVE }),
    ).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("401 sobe como sem-sessao e não repete o envio como visitante", async () => {
    const fetch = responder({ erro: "sem-sessao" }, 401)
    await expect(
      enviarPedidoDeAjuda({ assunto: "outro", texto: "Mensagem de teste.", chave: CHAVE }),
    ).rejects.toMatchObject({ codigo: "sem-sessao", status: 401 })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

describe("porta da Ajuda: meus chamados", () => {
  it("lê a lista e leva o cursor depois codificado", async () => {
    const depois = `2026-12-23T12:00:00.000Z|${ID}`
    const fetch = responder({ chamados: [chamado], proximo: depois })
    expect(await lerMeusChamados({ depois })).toEqual({
      chamados: [chamado],
      proximo: depois,
    })
    expect(fetch).toHaveBeenCalledWith(
      `/api/app/ajuda?depois=${encodeURIComponent(depois)}`,
      expect.anything(),
    )
  })

  it("lê a primeira página sem cursor", async () => {
    const fetch = responder({ chamados: [], proximo: null })
    expect(await lerMeusChamados()).toEqual({ chamados: [], proximo: null })
    expect(fetch).toHaveBeenCalledWith("/api/app/ajuda", expect.anything())
  })

  it("resposta fora do contrato é falha, não lista vazia", async () => {
    responder({ chamados: [{ ...chamado, situacao: "desconhecida" }], proximo: null })
    await expect(lerMeusChamados()).rejects.toMatchObject({
      mensagem: "Resposta do servidor fora do contrato.",
    })
    responder({ chamados: [chamado] })
    await expect(lerMeusChamados()).rejects.toBeInstanceOf(FalhaDaApi)
    responder({ chamados: [{ ...chamado, criadoEm: "" }], proximo: null })
    await expect(lerMeusChamados()).rejects.toBeInstanceOf(FalhaDaApi)
    responder({ chamados: [{ ...chamado, resposta: 42 }], proximo: null })
    await expect(lerMeusChamados()).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("erro do servidor sobe com o código mapeado", async () => {
    responder({ erro: "indisponivel" }, 503)
    await expect(lerMeusChamados()).rejects.toMatchObject({ codigo: "indisponivel", status: 503 })
    responder({ erro: "dados-invalidos" }, 400)
    await expect(lerMeusChamados({ depois: "torto" })).rejects.toMatchObject({
      codigo: "invalido",
    })
  })
})
