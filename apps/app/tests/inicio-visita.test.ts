import { afterEach, describe, expect, it, vi } from "vitest"
import { lerNovidades } from "@/lib/dados/novidades"
import {
  apagarVisita,
  dispensarNovidades,
  marcarLida,
  NOVA_VISITA_APOS,
  registrarVisita,
} from "@/src/inicio/visita"

function aparelho(): Storage {
  const dados = new Map<string, string>()
  return {
    getItem: (chave: string) => dados.get(chave) ?? null,
    setItem: (chave: string, valor: string) => void dados.set(chave, valor),
    removeItem: (chave: string) => void dados.delete(chave),
  } as unknown as Storage
}

const T0 = 1_800_000_000_000
const DEPOIS = T0 + NOVA_VISITA_APOS + 1

describe("última visita, só no aparelho", () => {
  it("primeira visita não tem novidade; a seguinte conta desde a anterior", () => {
    const loja = aparelho()
    expect(registrarVisita("a", T0, loja).desde).toBeNull()
    expect(registrarVisita("a", T0 + 60_000, loja).desde).toBeNull()
    expect(registrarVisita("a", DEPOIS + 60_000, loja).desde).toBe(T0 + 60_000)
    // voltar logo depois continua a mesma visita
    expect(registrarVisita("a", DEPOIS + 90_000, loja).desde).toBe(T0 + 60_000)
  })

  it("linha aberta e seção dispensada não voltam; visita nova recomeça", () => {
    const loja = aparelho()
    registrarVisita("a", T0, loja)
    const visita = registrarVisita("a", DEPOIS, loja)
    marcarLida("a", visita, "resposta-1", loja)
    expect(registrarVisita("a", DEPOIS + 1, loja).lidas).toEqual(["resposta-1"])
    dispensarNovidades("a", DEPOIS + 2, loja)
    expect(registrarVisita("a", DEPOIS + 3, loja).desde).toBeNull()
    expect(registrarVisita("a", DEPOIS + 4 + NOVA_VISITA_APOS, loja)).toMatchObject({
      desde: DEPOIS + 3,
      lidas: [],
    })
  })

  it("outra conta não lê a visita e sair apaga", () => {
    const loja = aparelho()
    registrarVisita("a", T0, loja)
    expect(registrarVisita("b", DEPOIS, loja).desde).toBeNull()
    apagarVisita("a", loja)
    expect(registrarVisita("a", DEPOIS, loja).desde).toBeNull()
  })

  it("relógio atrasado, lixo e aparelho sem armazenamento contam como primeira visita", () => {
    const loja = aparelho()
    registrarVisita("a", DEPOIS, loja)
    expect(registrarVisita("a", T0, loja).desde).toBeNull()
    loja.setItem("bivaque:visita:a", "{torto")
    expect(registrarVisita("a", DEPOIS, loja).desde).toBeNull()
    expect(registrarVisita("a", T0, null).desde).toBeNull()
  })
})

describe("lerNovidades", () => {
  afterEach(() => vi.unstubAllGlobals())
  const responder = (corpo: unknown) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(corpo), { status: 200 })),
    )

  it("manda só o instante e lê os dois itens", async () => {
    responder({
      pergunta: { id: "p", resposta: "r", titulo: "Quem conserta?", motivo: "minha", autor: "" },
      desapego: null,
    })
    expect(await lerNovidades(T0)).toEqual({
      pergunta: {
        id: "p",
        resposta: "r",
        titulo: "Quem conserta?",
        motivo: "minha",
        autor: "Alguém da cidade",
      },
      desapego: null,
    })
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe(
      `/api/app/inicio/novidades?desde=${encodeURIComponent(new Date(T0).toISOString())}`,
    )
  })

  it("recusa motivo fora do contrato", async () => {
    responder({
      pergunta: { id: "p", resposta: "r", titulo: "t", motivo: "vip", autor: "" },
      desapego: null,
    })
    await expect(lerNovidades(T0)).rejects.toMatchObject({ codigo: "indisponivel" })
  })
})
