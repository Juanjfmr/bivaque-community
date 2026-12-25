import { InfiniteQueryObserver, QueryClient, QueryObserver } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { ConsultaDeCidade } from "@/lib/dados/cidade"
import { cidadeParaSugerir, dadosDaSugestao, tentarSugerir } from "@/src/negocios/sugestao"
import {
  chaveDasSugestoes,
  invalidarSugestoes,
  juntarSugestoes,
  opcoesDasSugestoes,
} from "@/src/negocios/sugestoes"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"

const CONTA = "a".repeat(32)
const OUTRA = "b".repeat(32)
const CIDADE = "10000000-0000-4000-8000-000000000001"
const RECIBO = { id: "10000000-0000-4000-8000-000000000010", situacao: "recebida" as const }

const DADOS = dadosDaSugestao({
  cidadeId: CIDADE,
  campos: {
    nome: "Padaria Central",
    categoria: "alimentacao",
    bairro: "Centro",
    telefone: "(92) 99999-9999",
  },
  foto: undefined,
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("trava de envio em dobro e falha que preserva o digitado", () => {
  it("o segundo toque enquanto o primeiro está em curso é ignorado", async () => {
    const guarda = criarGuardaDeEnvio()
    let liberar: (() => void) | undefined
    const enviar = vi.fn(async () => {
      await new Promise<void>((resolve) => {
        liberar = resolve
      })
      return RECIBO
    })
    const primeira = tentarSugerir({ guarda, dados: DADOS, enviar })
    const segunda = await tentarSugerir({ guarda, dados: DADOS, enviar })
    expect(segunda).toEqual({ tipo: "ignorada" })
    expect(enviar).toHaveBeenCalledTimes(1)
    liberar?.()
    await expect(primeira).resolves.toEqual({ tipo: "recebida", recibo: RECIBO })
    expect(enviar).toHaveBeenCalledTimes(1)
  })

  it("falha não apaga o que foi digitado e libera a próxima tentativa", async () => {
    const guarda = criarGuardaDeEnvio()
    const enviar = vi
      .fn<() => Promise<typeof RECIBO>>()
      .mockRejectedValueOnce(new FalhaDaApi("limite", 429))
      .mockResolvedValueOnce(RECIBO)
    const copia = { ...DADOS }
    const falha = await tentarSugerir({ guarda, dados: DADOS, enviar })
    expect(falha).toEqual({
      tipo: "falha",
      mensagem: "Sua família já enviou sugestões demais hoje. Tente de novo amanhã.",
    })
    expect(DADOS).toEqual(copia)
    expect(guarda.ocupado()).toBe(false)
    await expect(tentarSugerir({ guarda, dados: DADOS, enviar })).resolves.toEqual({
      tipo: "recebida",
      recibo: RECIBO,
    })
    expect(enviar).toHaveBeenCalledTimes(2)
  })

  it("erro fora do cliente vira mensagem padrão, sem vazar texto técnico", async () => {
    const guarda = criarGuardaDeEnvio()
    const falha = await tentarSugerir({
      guarda,
      dados: DADOS,
      enviar: async () => {
        throw new Error("segredo do banco")
      },
    })
    expect(falha).toEqual({
      tipo: "falha",
      mensagem: "Não foi possível concluir a sugestão. Seus dados continuam aqui; tente de novo.",
    })
  })

  it("duas instâncias da mesma conta compartilham a trava da sugestão; outra conta não", async () => {
    const primeira = criarGuardaDeEnvio(chaveDeEnvio(CONTA, "sugestao"))
    const segunda = criarGuardaDeEnvio(chaveDeEnvio(CONTA, "sugestao"))
    const outraConta = criarGuardaDeEnvio(chaveDeEnvio(OUTRA, "sugestao"))
    let liberar: (() => void) | undefined
    const enviar = vi.fn(
      () =>
        new Promise<typeof RECIBO>((resolve) => {
          liberar = () => resolve(RECIBO)
        }),
    )

    const primeiraTentativa = tentarSugerir({ guarda: primeira, dados: DADOS, enviar })
    expect(segunda.ocupado()).toBe(true)
    expect(outraConta.ocupado()).toBe(false)
    expect(await tentarSugerir({ guarda: segunda, dados: DADOS, enviar })).toEqual({
      tipo: "ignorada",
    })
    expect(enviar).toHaveBeenCalledTimes(1)
    liberar?.()
    await expect(primeiraTentativa).resolves.toEqual({ tipo: "recebida", recibo: RECIBO })
    expect(segunda.ocupado()).toBe(false)
  })
})

describe("envio real em multipart pelo cliente", () => {
  it("manda cidadeId, campos e foto uma vez com sessão do app", async () => {
    const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(url).toBe("/api/app/negocios/sugestoes")
      expect(init?.method).toBe("POST")
      const form = init?.body
      expect(form).toBeInstanceOf(FormData)
      const corpo = form as FormData
      expect(corpo.get("cidadeId")).toBe(CIDADE)
      expect(corpo.get("nome")).toBe("Padaria Central")
      expect(corpo.get("categoria")).toBe("alimentacao")
      expect(corpo.get("bairro")).toBe("Centro")
      expect(corpo.get("telefone")).toBe("(92) 99999-9999")
      expect(corpo.get("foto")).toBeInstanceOf(File)
      return new Response(JSON.stringify(RECIBO), { status: 202 })
    })
    vi.stubGlobal("fetch", fetch)
    const foto = new File(["imagem"], "foto.png", { type: "image/png" })
    const resultado = await tentarSugerir({
      guarda: criarGuardaDeEnvio(),
      dados: dadosDaSugestao({
        cidadeId: CIDADE,
        campos: {
          nome: "Padaria Central",
          categoria: "alimentacao",
          bairro: "Centro",
          telefone: "(92) 99999-9999",
        },
        foto,
      }),
    })
    expect(resultado).toEqual({ tipo: "recebida", recibo: RECIBO })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("sem foto não manda o campo foto", async () => {
    const fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const corpo = init?.body as FormData
      expect(corpo.has("foto")).toBe(false)
      return new Response(JSON.stringify(RECIBO), { status: 202 })
    })
    vi.stubGlobal("fetch", fetch)
    await tentarSugerir({ guarda: criarGuardaDeEnvio(), dados: DADOS })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

describe("respostas 400, 403, 429, 503 e sem conexão no envio real", () => {
  it.each([
    [
      400,
      {
        erro: "dados-invalidos",
        campo: "nome",
        mensagem: "Informe o nome do negócio, com 2 a 80 caracteres.",
      },
      "Informe o nome do negócio, com 2 a 80 caracteres.",
    ],
    [403, { erro: "nivel-dois-necessario" }, "verificação de documento"],
    [429, { erro: "limite" }, "já enviou sugestões demais hoje"],
    [503, { erro: "indisponivel" }, "O serviço está indisponível agora."],
  ])("status %s mantém o digitado e explica o motivo", async (status, corpo, esperado) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(corpo), { status })),
    )
    const copia = { ...DADOS }
    const resultado = await tentarSugerir({ guarda: criarGuardaDeEnvio(), dados: DADOS })
    expect(resultado.tipo).toBe("falha")
    if (resultado.tipo === "falha") expect(resultado.mensagem).toContain(esperado)
    expect(DADOS).toEqual(copia)
  })

  it("sem conexão avisa e não promete envio automático", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch")
      }),
    )
    const resultado = await tentarSugerir({ guarda: criarGuardaDeEnvio(), dados: DADOS })
    expect(resultado).toEqual({
      tipo: "falha",
      mensagem: "Sem conexão. Confira a internet e tente de novo.",
    })
  })
})

describe("consulta das próprias sugestões", () => {
  it("junta páginas sem repetir id e mantém o cursor da última", () => {
    const linha = (id: string) => ({
      id,
      nome: "Padaria",
      categoria: "alimentacao",
      bairro: "Centro",
      criadaEm: "2026-12-23T00:00:00Z",
      situacao: "recebida" as const,
    })
    const juntada = juntarSugestoes([
      { sugestoes: [linha("1"), linha("2")], proximo: "c2" },
      { sugestoes: [linha("2"), linha("3")], proximo: null },
    ])
    expect(juntada?.sugestoes.map((item) => item.id)).toEqual(["1", "2", "3"])
    expect(juntada?.proximo).toBeNull()
    expect(juntarSugestoes([])).toBeNull()
  })

  it("invalidar relê só a lista da conta que enviou", () => {
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDasSugestoes(CONTA), { pages: [], pageParams: [null] })
    cliente.setQueryData(chaveDasSugestoes(OUTRA), { pages: [], pageParams: [null] })
    invalidarSugestoes(cliente, CONTA)
    expect(cliente.getQueryState(chaveDasSugestoes(CONTA))?.isInvalidated).toBe(true)
    expect(cliente.getQueryState(chaveDasSugestoes(OUTRA))?.isInvalidated).not.toBe(true)
  })

  it("busca a próxima página pelo cursor com o QueryClient real", async () => {
    const primeira = "10000000-0000-4000-8000-000000000010"
    const fetch = vi.fn(async (url: string | URL | Request) => {
      const texto = typeof url === "string" ? url : url instanceof URL ? url.href : url.url
      const depois = new URL(texto, "http://x").searchParams.get("depois")
      const sugestao = {
        id: primeira,
        nome: "Padaria",
        categoria: "alimentacao",
        bairro: "Centro",
        criadaEm: "2026-12-23T00:00:00Z",
        situacao: depois === null ? "recebida" : "analisada",
      }
      return new Response(
        JSON.stringify({
          sugestoes: [sugestao],
          proximo: depois === null ? primeira : null,
        }),
        { status: 200 },
      )
    })
    vi.stubGlobal("fetch", fetch)
    const cliente = new QueryClient()
    const observador = new InfiniteQueryObserver(cliente, opcoesDasSugestoes(CONTA))
    const cancelar = observador.subscribe(() => {})
    try {
      await vi.waitFor(() => expect(observador.getCurrentResult().data?.pages.length).toBe(1))
      expect(observador.getCurrentResult().hasNextPage).toBe(true)
      await observador.fetchNextPage()
      await vi.waitFor(() => {
        expect(observador.getCurrentResult().data?.pages.length).toBe(2)
        expect(observador.getCurrentResult().hasNextPage).toBe(false)
      })
      const juntada = juntarSugestoes(observador.getCurrentResult().data?.pages ?? [])
      expect(juntada?.sugestoes).toHaveLength(1)
      expect(fetch).toHaveBeenCalledTimes(2)
    } finally {
      cancelar()
    }
  })
})

describe("cidade do envio", () => {
  const LIDA = { cidade: { id: CIDADE, nome: "Manaus", uf: "AM" } } as ConsultaDeCidade
  const observar = (queryFn: () => Promise<ConsultaDeCidade>) => {
    const observador = new QueryObserver(new QueryClient(), {
      queryKey: ["cidade"],
      queryFn,
      retry: false,
    })
    return { observador, parar: observador.subscribe(() => {}) }
  }

  it("enviar antes de a cidade chegar espera a leitura em curso, sem pedir de novo", async () => {
    let chegar: ((cidade: ConsultaDeCidade) => void) | undefined
    const ler = vi.fn(
      () =>
        new Promise<ConsultaDeCidade>((resolve) => {
          chegar = resolve
        }),
    )
    const { observador, parar } = observar(ler)
    const cidade = cidadeParaSugerir(observador.getCurrentResult())
    await vi.waitFor(() => expect(chegar).toBeDefined())
    chegar?.(LIDA)
    await expect(cidade).resolves.toBe(CIDADE)
    expect(ler).toHaveBeenCalledTimes(1)
    parar()
  })

  it("leitura recusada ou sem conexão não vira cidade", async () => {
    const { observador, parar } = observar(() => Promise.reject(new FalhaDaApi("limite", 503)))
    await expect(cidadeParaSugerir(observador.getCurrentResult())).resolves.toBeNull()
    parar()
    const refetch = vi.fn()
    await expect(cidadeParaSugerir({ fetchStatus: "paused", refetch })).resolves.toBeNull()
    expect(refetch).not.toHaveBeenCalled()
  })
})
