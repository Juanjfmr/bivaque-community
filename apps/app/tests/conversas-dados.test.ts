import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { buscarConversa, enviarMensagem, lerConversas } from "@/lib/dados/conversas"

const conversa = {
  id: "c1",
  nome: "Maria",
  outroId: "u-maria",
  tipo: "provider",
  contextoId: "p1",
  ultima: "Oi",
  ultimaEm: "2026-11-05T11:00:00Z",
  porLer: true,
}
const mensagem = { id: "m1", conteudo: "Olá", minha: true, criadaEm: "2026-11-05T12:00:00Z" }
function responder(corpo: unknown, status = 200) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(corpo), { status }))
  vi.stubGlobal("fetch", fetch)
  return fetch
}
afterEach(() => vi.unstubAllGlobals())

describe("porta de conversas", () => {
  it("lê a caixa e encaminha cursor e sinal", async () => {
    const fetch = responder({ conversas: [conversa], proximo: "cursor", porLer: 1 })
    const signal = new AbortController().signal
    expect(await lerConversas({ depois: "um|dois", signal })).toEqual({
      conversas: [conversa],
      proximo: "cursor",
      porLer: 1,
    })
    expect(fetch).toHaveBeenCalledWith(
      "/api/app/conversas?depois=um%7Cdois",
      expect.objectContaining({ signal }),
    )
  })
  it("sem ultimaEm na resposta, a linha fica sem horário (null), não inventado", async () => {
    const { ultimaEm: _ignorado, ...semHora } = conversa
    responder({ conversas: [semHora], proximo: null, porLer: 0 })
    const caixa = await lerConversas()
    expect(caixa.conversas[0]?.ultimaEm).toBeNull()
  })
  it("lê detalhe e mensagens", async () => {
    responder({ conversa, mensagens: [mensagem], anterior: null })
    expect(await buscarConversa("c1")).toMatchObject({
      conversa,
      mensagens: [mensagem],
      anterior: null,
    })
  })
  it("o assunto vem na resposta da conversa; null quando fora do alcance", async () => {
    const assunto = {
      titulo: "Bicicleta aro 29",
      foto: "https://exemplo.invalid/b.jpg",
      precoCents: 45000,
    }
    responder({ conversa, mensagens: [mensagem], anterior: null, assunto })
    expect((await buscarConversa("c1")).assunto).toEqual(assunto)
    responder({ conversa, mensagens: [mensagem], anterior: null, assunto: null })
    expect((await buscarConversa("c1")).assunto).toBeNull()
  })
  it("assunto fora do contrato é falha, não assunto inventado", async () => {
    responder({ conversa, mensagens: [mensagem], anterior: null, assunto: { titulo: 3 } })
    await expect(buscarConversa("c1")).rejects.toBeInstanceOf(FalhaDaApi)
    responder({
      conversa,
      mensagens: [mensagem],
      anterior: null,
      assunto: { titulo: "X", foto: null, precoCents: 1.5 },
    })
    await expect(buscarConversa("c1")).rejects.toBeInstanceOf(FalhaDaApi)
  })
  it("envia e mostra a mensagem gravada", async () => {
    const fetch = responder({ mensagem }, 201)
    expect(await enviarMensagem("c1", "Olá")).toEqual(mensagem)
    expect(fetch).toHaveBeenCalledWith(
      "/api/app/conversas/c1/mensagens",
      expect.objectContaining({ method: "POST", body: '{"texto":"Olá"}' }),
    )
  })
  it("resposta quebrada é falha, não caixa vazia", async () => {
    responder({})
    await expect(lerConversas()).rejects.toBeInstanceOf(FalhaDaApi)
  })
  it("propaga falha de escrita", async () => {
    responder({ erro: "indisponivel" }, 503)
    await expect(enviarMensagem("c1", "Olá")).rejects.toMatchObject({ codigo: "indisponivel" })
  })
})
