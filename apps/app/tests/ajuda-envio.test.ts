import { afterEach, describe, expect, it, vi } from "vitest"
import type { PedidoDeAjudaParaEnviar } from "@/lib/dados/ajuda"
import {
  type DadosDoEnvioDeAjuda,
  esquecerEnvioDeAjuda,
  iniciarEnvioDeAjuda,
  limparResultadoDoEnvioDeAjuda,
  situacaoDoEnvioDeAjuda,
} from "@/src/ajuda/envio"
import {
  guardarRascunhoDeAjuda,
  lerRascunhoDeAjuda,
  RASCUNHO_DE_AJUDA_VAZIO,
} from "@/src/ajuda/rascunho"
import type { EstadoDaSessaoNaAjuda } from "@/src/ajuda/sessao"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"

const CHAVE = "11111111-1111-4111-8111-111111111111"

function armazenamento(): Storage {
  const dados = new Map<string, string>()
  return {
    get length() {
      return dados.size
    },
    clear: () => dados.clear(),
    getItem: (chave: string) => dados.get(chave) ?? null,
    key: (indice: number) => [...dados.keys()][indice] ?? null,
    removeItem: (chave: string) => {
      dados.delete(chave)
    },
    setItem: (chave: string, valor: string) => {
      dados.set(chave, valor)
    },
  }
}

const chavesUsadas: string[] = []

afterEach(() => {
  for (const chave of chavesUsadas.splice(0)) esquecerEnvioDeAjuda(chave)
  vi.unstubAllGlobals()
})

function preparar(opcoes: {
  estado: EstadoDaSessaoNaAjuda
  contato?: string
  pedido?: Partial<PedidoDeAjudaParaEnviar>
  comRascunho?: boolean
  aoConcluir?: DadosDoEnvioDeAjuda["aoConcluir"]
}) {
  const escopo = `escopo-${Math.random().toString(36).slice(2)}`
  const chave = chaveDeEnvio(escopo, "ajuda")
  chavesUsadas.push(chave)
  const local = armazenamento()
  const pedido: PedidoDeAjudaParaEnviar = {
    assunto: "defeito",
    texto: "O botão de enviar não funciona.",
    ...(opcoes.contato === undefined ? {} : { contato: opcoes.contato }),
    chave: CHAVE,
    ...opcoes.pedido,
  }
  if (opcoes.comRascunho !== false) {
    guardarRascunhoDeAjuda(
      escopo,
      { assunto: pedido.assunto, texto: pedido.texto, chave: pedido.chave },
      local,
    )
  }
  const dados: DadosDoEnvioDeAjuda = {
    chave,
    escopo,
    estado: opcoes.estado,
    pedido,
    guarda: criarGuardaDeEnvio(chave),
    armazenamento: local,
    ...(opcoes.aoConcluir === undefined ? {} : { aoConcluir: opcoes.aoConcluir }),
  }
  return { escopo, chave, local, pedido, dados }
}

function resposta(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/json" },
  })
}

function corpoDaChamada(buscar: ReturnType<typeof vi.fn>, indice: number): Record<string, unknown> {
  const chamada = buscar.mock.calls[indice] as unknown as [string, RequestInit]
  return JSON.parse(String(chamada[1].body)) as Record<string, unknown>
}

async function esperarFim(chave: string): Promise<void> {
  await vi.waitFor(() => expect(situacaoDoEnvioDeAjuda(chave).enviando).toBe(false))
}

describe("sessão desconhecida no envio da Ajuda", () => {
  it("contato-nao-permitido reenvia UMA vez sem contato e com chave nova", async () => {
    const aoConcluir = vi.fn()
    const { chave, local, dados } = preparar({
      estado: "desconhecida",
      contato: "ajuda@exemplo.com",
      aoConcluir,
    })
    const buscar = vi
      .fn()
      .mockResolvedValueOnce(resposta({ erro: "contato-nao-permitido" }, 400))
      .mockResolvedValueOnce(resposta({ id: "a1000000-0000-4000-8000-000000000001" }, 201))
    vi.stubGlobal("fetch", buscar)

    expect(iniciarEnvioDeAjuda(dados)).toBe(true)
    await esperarFim(chave)

    expect(buscar).toHaveBeenCalledTimes(2)
    const primeiro = corpoDaChamada(buscar, 0)
    const segundo = corpoDaChamada(buscar, 1)
    expect(primeiro["contato"]).toBe("ajuda@exemplo.com")
    expect(primeiro["chave"]).toBe(CHAVE)
    expect("contato" in segundo).toBe(false)
    expect(segundo["chave"]).not.toBe(CHAVE)
    expect(segundo["chave"]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    )
    expect(segundo["assunto"]).toBe("defeito")
    expect(segundo["texto"]).toBe("O botão de enviar não funciona.")

    const situacao = situacaoDoEnvioDeAjuda(chave)
    expect(situacao.resultado).toEqual({
      tipo: "conta",
      id: "a1000000-0000-4000-8000-000000000001",
    })
    expect(situacao.erro).toBe("")
    expect(lerRascunhoDeAjuda(dados.escopo, local)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
    expect(aoConcluir).toHaveBeenCalledTimes(1)
    limparResultadoDoEnvioDeAjuda(chave)
    expect(situacaoDoEnvioDeAjuda(chave).resultado).toBeNull()
  })

  it("não repete uma segunda vez: contato-nao-permitido de novo para com erro e rascunho novo", async () => {
    const { chave, local, escopo, dados } = preparar({
      estado: "desconhecida",
      contato: "ajuda@exemplo.com",
    })
    const buscar = vi.fn(async () => resposta({ erro: "contato-nao-permitido" }, 400))
    vi.stubGlobal("fetch", buscar)

    iniciarEnvioDeAjuda(dados)
    await esperarFim(chave)

    expect(buscar).toHaveBeenCalledTimes(2)
    expect(situacaoDoEnvioDeAjuda(chave).resultado).toBeNull()
    expect(situacaoDoEnvioDeAjuda(chave).erro).toBe(
      "Com a sua sessão, a resposta chega nos seus avisos. Não é preciso contato.",
    )
    const chaveNova = corpoDaChamada(buscar, 1)["chave"]
    expect(lerRascunhoDeAjuda(escopo, local).chave).toBe(chaveNova)
  })

  it("contato-obrigatorio revela o campo e pede foco, sem reenviar sozinho", async () => {
    const conta = preparar({ estado: "conta" })
    const buscar = vi.fn(async () =>
      resposta(
        {
          erro: "contato-obrigatorio",
          mensagem: "Deixe um e-mail ou um telefone com DDD para respondermos.",
        },
        400,
      ),
    )
    vi.stubGlobal("fetch", buscar)
    iniciarEnvioDeAjuda(conta.dados)
    await esperarFim(conta.chave)
    expect(buscar).toHaveBeenCalledTimes(1)
    expect(situacaoDoEnvioDeAjuda(conta.chave)).toMatchObject({
      exigeContato: true,
      focoEmContato: 1,
      erro: "Deixe um e-mail ou um telefone com DDD para respondermos.",
      resultado: null,
    })

    const desconhecida = preparar({ estado: "desconhecida", contato: "ajuda@exemplo.com" })
    const buscar2 = vi.fn(async () => resposta({ erro: "contato-obrigatorio" }, 400))
    vi.stubGlobal("fetch", buscar2)
    iniciarEnvioDeAjuda(desconhecida.dados)
    await esperarFim(desconhecida.chave)
    expect(buscar2).toHaveBeenCalledTimes(1)
    expect(situacaoDoEnvioDeAjuda(desconhecida.chave)).toMatchObject({
      exigeContato: true,
      focoEmContato: 1,
    })
  })

  it("401 sem-sessao não vira envio de visitante nem reenvia sem contato", async () => {
    const { chave, dados } = preparar({ estado: "desconhecida", contato: "ajuda@exemplo.com" })
    const buscar = vi.fn(async () => resposta({ erro: "sem-sessao" }, 401))
    vi.stubGlobal("fetch", buscar)

    iniciarEnvioDeAjuda(dados)
    await esperarFim(chave)

    expect(buscar).toHaveBeenCalledTimes(1)
    expect(situacaoDoEnvioDeAjuda(chave).resultado).toBeNull()
    expect(situacaoDoEnvioDeAjuda(chave).erro).toBe(
      "Sua sessão expirou. Entre de novo para continuar.",
    )
    expect(situacaoDoEnvioDeAjuda(chave).exigeContato).toBe(false)
  })
})

describe("envio em curso sobrevive à folha fechada", () => {
  it("seguindo em curso bloqueia outro envio e sai do estado ocupado ao terminar com sucesso", async () => {
    const aoConcluir = vi.fn()
    const { chave, local, escopo, dados } = preparar({ estado: "conta", aoConcluir })
    let resolver: (resposta: Response) => void = () => {}
    const buscar = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolver = resolve
        }),
    )
    vi.stubGlobal("fetch", buscar)

    expect(iniciarEnvioDeAjuda(dados)).toBe(true)
    expect(situacaoDoEnvioDeAjuda(chave).enviando).toBe(true)
    // Negativo: reabrir e tocar de novo com o envio em curso não dispara outro pedido.
    expect(iniciarEnvioDeAjuda(dados)).toBe(false)
    expect(buscar).toHaveBeenCalledTimes(1)
    expect(lerRascunhoDeAjuda(escopo, local).texto).toBe("O botão de enviar não funciona.")

    resolver(resposta({ id: "a1000000-0000-4000-8000-000000000002" }, 201))
    await esperarFim(chave)

    expect(situacaoDoEnvioDeAjuda(chave).enviando).toBe(false)
    expect(situacaoDoEnvioDeAjuda(chave).resultado).toEqual({
      tipo: "conta",
      id: "a1000000-0000-4000-8000-000000000002",
    })
    expect(lerRascunhoDeAjuda(escopo, local)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
    expect(aoConcluir).toHaveBeenCalledWith({
      tipo: "conta",
      id: "a1000000-0000-4000-8000-000000000002",
    })
  })

  it("falha também tira do estado ocupado, guarda o erro e mantém o rascunho", async () => {
    const aoConcluir = vi.fn()
    const { chave, local, escopo, dados } = preparar({ estado: "conta", aoConcluir })
    const buscar = vi.fn(async () => {
      throw new TypeError("rede")
    })
    vi.stubGlobal("fetch", buscar)

    iniciarEnvioDeAjuda(dados)
    await esperarFim(chave)

    expect(situacaoDoEnvioDeAjuda(chave).enviando).toBe(false)
    expect(situacaoDoEnvioDeAjuda(chave).resultado).toBeNull()
    expect(situacaoDoEnvioDeAjuda(chave).erro).toBe(
      "Você está sem internet. O texto continua aqui; envie quando a internet voltar.",
    )
    expect(aoConcluir).not.toHaveBeenCalled()
    expect(lerRascunhoDeAjuda(escopo, local).texto).toBe("O botão de enviar não funciona.")
  })
})
