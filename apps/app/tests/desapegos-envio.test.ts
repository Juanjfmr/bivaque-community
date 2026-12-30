import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  editarDesapegoComGuarda,
  publicarDesapegoComGuarda,
  repeticaoConfere,
} from "@/src/desapegos/envio"
import { mensagemDaFalha } from "@/src/desapegos/estado"
import type { CamposDoDesapego } from "@/src/desapegos/formulario"
import {
  apagarRascunhoDoDesapego,
  guardarRascunhoDoDesapego,
  lerRascunhoDoDesapego,
} from "@/src/desapegos/rascunho"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"

const ESCOPO = "a".repeat(32)

function dados() {
  return {
    titulo: "Sofá de 3 lugares",
    bairro: "Centro",
    preco: "650",
    descricao: "Bom estado.",
    categoria: "casa_moveis",
    condicao: "used",
    retirada: "Na portaria",
    disponivelAte: "2026-12-30",
    pagamento: "pix_or_cash",
  }
}

function armazenamento(): Storage {
  const dados = new Map<string, string>()
  return {
    get length() {
      return dados.size
    },
    clear: () => dados.clear(),
    getItem: (chave) => dados.get(chave) ?? null,
    key: (indice) => [...dados.keys()][indice] ?? null,
    removeItem: (chave) => {
      dados.delete(chave)
    },
    setItem: (chave, valor) => {
      dados.set(chave, valor)
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("publicar desapego sob a trava de envio", () => {
  it("o segundo toque enquanto o primeiro está em curso é ignorado; a mesma chave não duplica", async () => {
    let resolver: (resposta: Response) => void = () => {}
    const buscar = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolver = resolve
        }),
    )
    vi.stubGlobal("fetch", buscar)
    const chave = chaveDeEnvio(ESCOPO, "desapego", "novo")
    const primeiraTela = criarGuardaDeEnvio(chave)
    const segundaTela = criarGuardaDeEnvio(chave)
    const mensagem = (falha: unknown) => mensagemDaFalha(falha, "publicar")

    const primeiro = publicarDesapegoComGuarda({
      guarda: primeiraTela,
      dados: dados(),
      chave: "11111111-1111-4111-8111-111111111111",
      fotos: [],
      mensagem,
    })
    const segundo = await publicarDesapegoComGuarda({
      guarda: segundaTela,
      dados: dados(),
      chave: "11111111-1111-4111-8111-111111111111",
      fotos: [],
      mensagem,
    })
    expect(segundo).toEqual({ tipo: "ignorado" })
    expect(buscar).toHaveBeenCalledTimes(1)

    resolver(new Response(JSON.stringify({ anuncio: { id: "a1" } }), { status: 201 }))
    expect(await primeiro).toEqual({ tipo: "publicado", id: "a1" })
    expect(segundaTela.ocupado()).toBe(false)

    buscar.mockResolvedValueOnce(
      new Response(JSON.stringify({ anuncio: { id: "a2" } }), { status: 201 }),
    )
    expect(
      await publicarDesapegoComGuarda({
        guarda: segundaTela,
        dados: dados(),
        chave: "11111111-1111-4111-8111-111111111111",
        fotos: [],
        mensagem,
      }),
    ).toEqual({ tipo: "publicado", id: "a2" })
    expect(buscar).toHaveBeenCalledTimes(2)
    const chamada1 = buscar.mock.calls[0] as unknown as [string, RequestInit]
    const chamada2 = buscar.mock.calls[1] as unknown as [string, RequestInit]
    expect(chamada1[0]).toBe("/api/app/mercado")
    expect(chamada1[1].method).toBe("POST")
    expect(chamada2[0]).toBe("/api/app/mercado")
    const corpo1 = JSON.parse(String(chamada1[1].body)) as Record<string, unknown>
    expect(corpo1).toMatchObject({
      chave: "11111111-1111-4111-8111-111111111111",
      titulo: "Sofá de 3 lugares",
      preco: "650",
      categoria: "casa_moveis",
      condicao: "used",
      retirada: "Na portaria",
      disponivelAte: "2026-12-30",
      fotos: [],
    })
  })

  it("a falha mantém o rascunho com todo o texto e a chave para repetir sem duplicar", async () => {
    const storage = armazenamento()
    const campos: CamposDoDesapego = {
      titulo: "Sofá de 3 lugares",
      categoria: "casa_moveis",
      condicao: "used",
      modo: "vender",
      preco: "650",
      descricao: "Bom estado.",
      bairro: "Centro",
      retirada: "Na portaria",
      disponivelAte: "2026-12-30",
      pagamento: "pix_or_cash",
    }
    const chave = "22222222-2222-4222-8222-222222222222"
    guardarRascunhoDoDesapego(ESCOPO, { campos, chave }, undefined, storage)
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ erro: "escrita-indisponivel" }), { status: 500 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ anuncio: { id: "a1" } }), { status: 201 }),
      )
    vi.stubGlobal("fetch", fetchMock)
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "desapego", "novo"))
    const mensagem = (falha: unknown) => mensagemDaFalha(falha, "publicar")

    const falhou = await publicarDesapegoComGuarda({
      guarda,
      dados: dados(),
      chave,
      fotos: [],
      mensagem,
    })
    expect(falhou).toEqual({
      tipo: "falha",
      mensagem: "Não foi possível publicar o anúncio. Seu texto continua aqui.",
    })
    const guardado = lerRascunhoDoDesapego(ESCOPO, undefined, storage)
    expect(guardado).toEqual({ campos, chave })

    const tentouDeNovo = await publicarDesapegoComGuarda({
      guarda,
      dados: dados(),
      chave: guardado?.chave ?? "",
      fotos: [],
      mensagem,
    })
    expect(tentouDeNovo).toEqual({ tipo: "publicado", id: "a1" })
    const corpos = fetchMock.mock.calls.map(
      ([, init]) => JSON.parse(String((init as RequestInit).body)) as Record<string, unknown>,
    )
    expect(corpos.map((corpo) => corpo["chave"])).toEqual([chave, chave])
    expect(corpos[1]).toMatchObject(dados())

    apagarRascunhoDoDesapego(ESCOPO, undefined, storage)
    expect(lerRascunhoDoDesapego(ESCOPO, undefined, storage)).toBeNull()
  })

  it("403 de nível 2 explica a verificação de documento e mantém o rascunho", async () => {
    const storage = armazenamento()
    guardarRascunhoDoDesapego(
      ESCOPO,
      {
        campos: { ...dados(), modo: "vender", disponivelAte: "2026-12-30" } as CamposDoDesapego,
        chave: "k",
      },
      undefined,
      storage,
    )
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              erro: "nivel-dois-necessario",
              motivo: "Confirme com seu e-mail funcional ou um documento.",
              caminhos: ["email-funcional", "documento"],
            }),
            { status: 403 },
          ),
      ),
    )
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "desapego", "novo"))
    const resultado = await publicarDesapegoComGuarda({
      guarda,
      dados: dados(),
      chave: "k",
      fotos: [],
      mensagem: (falha) => mensagemDaFalha(falha, "publicar"),
    })
    expect(resultado.tipo).toBe("falha")
    if (resultado.tipo === "falha") expect(resultado.mensagem).toContain("verificação de documento")
    expect(lerRascunhoDoDesapego(ESCOPO, undefined, storage)?.campos.titulo).toBe(
      "Sofá de 3 lugares",
    )
  })

  it("duplo toque na edição também grava uma vez só, por anúncio", async () => {
    let resolver: (resposta: Response) => void = () => {}
    const buscar = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolver = resolve
        }),
    )
    vi.stubGlobal("fetch", buscar)
    const id = "33333333-3333-4333-8333-333333333333"
    const guardaA = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "desapego", id))
    const guardaB = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "desapego", id))
    const mensagem = (falha: unknown) => mensagemDaFalha(falha, "editar")
    const primeiro = editarDesapegoComGuarda({ guarda: guardaA, id, dados: dados(), mensagem })
    const segundo = await editarDesapegoComGuarda({ guarda: guardaB, id, dados: dados(), mensagem })
    expect(segundo).toEqual({ tipo: "ignorado" })
    expect(buscar).toHaveBeenCalledTimes(1)
    resolver(new Response(JSON.stringify({ anuncio: { id } }), { status: 200 }))
    expect(await primeiro).toEqual({ tipo: "publicado", id })
    const [url, init] = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`/api/app/mercado/${id}`)
    expect(init.method).toBe("PATCH")
    const corpo = JSON.parse(String(init.body)) as Record<string, unknown>
    expect(corpo).toMatchObject(dados())
    expect("fotos" in corpo).toBe(false)
  })

  it("editar com foto nova manda a imagem e foto inválida vira falha sem chamar o servidor", async () => {
    const buscar = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ anuncio: { id: "a1" } }), { status: 200 }))
    vi.stubGlobal("fetch", buscar)
    const id = "44444444-4444-4444-8444-444444444444"
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "desapego", id))
    const comFoto = await editarDesapegoComGuarda({
      guarda,
      id,
      dados: dados(),
      fotos: [{ id: "f1" }, { nova: "data:image/png;base64,YWJj" }],
      mensagem: (falha) => mensagemDaFalha(falha, "editar"),
    })
    expect(comFoto).toEqual({ tipo: "publicado", id })
    const corpo = JSON.parse(
      String((buscar.mock.calls[0] as unknown as [string, RequestInit])[1].body),
    ) as Record<string, unknown>
    expect(corpo["fotos"]).toEqual([{ id: "f1" }, { tipo: "image/png", conteudo: "YWJj" }])

    const antes = buscar.mock.calls.length
    const invalida = await editarDesapegoComGuarda({
      guarda,
      id,
      dados: dados(),
      fotos: [{ nova: "nao-e-data-url" }],
      mensagem: (falha) => mensagemDaFalha(falha, "editar"),
    })
    expect(invalida).toEqual({
      tipo: "falha",
      mensagem: "Não foi possível salvar a alteração. Seu texto continua aqui.",
    })
    expect(buscar.mock.calls.length).toBe(antes)
  })

  it("a repetição devolve jaExistia e só confere como sucesso quando a chave e os campos são os do envio perdido", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ anuncio: { id: "antigo" }, jaExistia: true }), {
            status: 200,
          }),
      ),
    )
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "desapego", "novo"))
    const resultado = await publicarDesapegoComGuarda({
      guarda,
      dados: dados(),
      chave: "55555555-5555-4555-8555-555555555555",
      fotos: [],
      mensagem: (falha) => mensagemDaFalha(falha, "publicar"),
    })
    expect(resultado).toEqual({ tipo: "publicado", id: "antigo", jaExistia: true })

    const campos: CamposDoDesapego = {
      titulo: "Sofá de 3 lugares",
      categoria: "casa_moveis",
      condicao: "used",
      modo: "vender",
      preco: "650",
      descricao: "Bom estado.",
      bairro: "Centro",
      retirada: "Na portaria",
      disponivelAte: "2026-12-30",
      pagamento: "pix_or_cash",
    }
    const enviado = { chave: "k1", campos }
    expect(repeticaoConfere(enviado, "k1", campos)).toBe(true)
    expect(repeticaoConfere(enviado, "k1", { ...campos, titulo: "Mudou" })).toBe(false)
    expect(repeticaoConfere({ ...enviado, chave: "k2" }, "k1", campos)).toBe(false)
    expect(repeticaoConfere(null, "k1", campos)).toBe(false)
  })

  it("401 no envio vira falha de sessão sem limpar a trava para o próximo envio", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ erro: "sem-sessao" }), { status: 401 })),
    )
    const guarda = criarGuardaDeEnvio(chaveDeEnvio(ESCOPO, "desapego", "novo"))
    const resultado = await publicarDesapegoComGuarda({
      guarda,
      dados: dados(),
      chave: "k",
      fotos: [],
      mensagem: (falha: unknown) =>
        falha instanceof FalhaDaApi ? mensagemDaFalha(falha, "publicar") : "",
    })
    expect(resultado).toEqual({
      tipo: "falha",
      mensagem: "Sua sessão expirou. Entre de novo para continuar.",
    })
    expect(guarda.ocupado()).toBe(false)
  })
})
