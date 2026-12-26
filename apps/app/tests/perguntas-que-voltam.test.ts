import { afterEach, describe, expect, it, vi } from "vitest"
import { lerPerguntasQueVoltam, type PerguntaQueVolta } from "@/lib/dados/perguntas-que-voltam"
import { detalheDaPergunta } from "@/src/telas/comunidade/SempreVoltam"

const PERGUNTA: PerguntaQueVolta = {
  id: "p1",
  titulo: "Quem limpa ar?",
  respostas: 3,
  resumo: false,
  negocios: 0,
  negocio: null,
}
const responder = (corpo: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(corpo), { status: 200 })),
  )

describe("perguntas que sempre voltam", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("o cartão diz o que a pergunta tem de verdade", () => {
    expect(detalheDaPergunta({ ...PERGUNTA, negocios: 2 })).toBe("2 contatos indicados")
    expect(detalheDaPergunta({ ...PERGUNTA, respostas: 1 })).toBe("1 resposta")
    expect(detalheDaPergunta({ ...PERGUNTA, respostas: 0, resumo: true })).toBe(
      "Resumo do Bivaque",
    )
  })

  it("lê o contrato e recusa o que foge dele", async () => {
    responder({ perguntas: [PERGUNTA] })
    expect(await lerPerguntasQueVoltam()).toEqual([PERGUNTA])
    responder({ perguntas: [{ ...PERGUNTA, respostas: -1 }] })
    await expect(lerPerguntasQueVoltam()).rejects.toMatchObject({ codigo: "indisponivel" })
    responder({})
    await expect(lerPerguntasQueVoltam()).rejects.toMatchObject({ codigo: "indisponivel" })
  })
})
