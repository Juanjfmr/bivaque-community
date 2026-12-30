import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it, vi } from "vitest"

import { FalhaDaApi } from "@/lib/api/cliente"
import {
  abrirInteresse,
  buscarAnuncio,
  editarDesapego,
  editarImovel,
  lerMercado,
  listarAnunciosSalvos,
  marcarSalvoAnuncio,
  mudarSituacao,
  publicarImovel,
  renovarAnuncio,
} from "@/lib/dados/mercado"

/**
 * A porta do Mercado (LAN-F06), espelhando `eventos-dados.test.ts`: caminho,
 * método, corpo e tradução da resposta. O que mais importa aqui é o que quebra
 * silencioso — resposta fora do contrato falha alto, nunca vira lista vazia, e
 * campo sem dado continua null em vez de zero inventado.
 */

function responder(corpo: unknown, status = 200) {
  const buscar = vi.fn(async () => new Response(JSON.stringify(corpo), { status }))
  vi.stubGlobal("fetch", buscar)
  return buscar
}

function chamada(buscar: ReturnType<typeof responder>) {
  const [caminho, init] = buscar.mock.calls[0] as unknown as [string, RequestInit]
  return { caminho, init }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

const ANUNCIO = {
  id: "a1",
  tipo: "property",
  titulo: "Apartamento 3 quartos",
  descricao: "98 m², 2 vagas, área de lazer completa.",
  precoCents: 320_000,
  deal: "rent",
  bairro: "Ponta Negra",
  cidade: "Manaus",
  status: "active",
  condicao: null,
  categoria: null,
  quartos: 3,
  tipoImovel: "apartment",
  areaM2: 98,
  condoFeeCents: 72_000,
  foto: "https://exemplo.invalid/assinada",
  criadoEm: "2026-11-01T12:00:00.000Z",
}

describe("lista do Mercado", () => {
  it("traduz o shape real e pergunta pela aba", async () => {
    const buscar = responder({
      anuncios: [ANUNCIO],
      proximo: "2026-11-01T12:00:00.000Z|a1",
      cidade: "Manaus",
    })
    const lista = await lerMercado({ tipo: "property" })
    expect(chamada(buscar).caminho).toBe("/api/app/mercado?tipo=property")
    expect(lista.anuncios[0]).toMatchObject({
      id: "a1",
      tipo: "property",
      titulo: "Apartamento 3 quartos",
      precoCents: 320_000,
      deal: "rent",
      quartos: 3,
      foto: "https://exemplo.invalid/assinada",
    })
    expect(lista.proximo).toBe("2026-11-01T12:00:00.000Z|a1")
    // A cidade vem da rota (sessão), não da demonstração.
    expect(lista.cidade).toBe("Manaus")
  })

  // RUN-175: campo aditivo no shape — a tela mostra a escolha REAL. Resposta
  // antiga (sem o campo) não é falha de contrato: vira "sem escolha".
  it("lê a escolha publicada e trata ausência como anúncio antigo", async () => {
    const comEscolha = responder({
      anuncios: [
        { ...ANUNCIO, localizacaoPublica: "exata" },
        { ...ANUNCIO, localizacaoPublica: "aproximada" },
        ANUNCIO,
      ],
      proximo: null,
      cidade: null,
    })
    const lista = await lerMercado({ tipo: "property" })
    expect(lista.anuncios.map((anuncio) => anuncio.localizacaoPublica)).toEqual([
      "exata",
      "aproximada",
      null,
    ])
    expect(comEscolha).toHaveBeenCalledTimes(1)
  })

  it("monta ordem e cursor na query string", async () => {
    const buscar = responder({ anuncios: [], proximo: null, cidade: null })
    await lerMercado({ tipo: "item", ordem: "price_asc", depois: "2026-11-01T12:00:00.000Z|a1" })
    expect(chamada(buscar).caminho).toBe(
      "/api/app/mercado?tipo=item&ordem=price_asc&depois=2026-11-01T12%3A00%3A00.000Z%7Ca1",
    )
  })

  it("só monta os filtros de imóvel quando o tipo é property", async () => {
    const comImovel = responder({ anuncios: [], proximo: null, cidade: null })
    await lerMercado({ tipo: "property", quartos: 3, valorMax: 4_000, tipoImovel: "apartment" })
    expect(chamada(comImovel).caminho).toBe(
      "/api/app/mercado?tipo=property&quartos=3&valor_max=4000&tipo_imovel=apartment",
    )

    const comItem = responder({ anuncios: [], proximo: null, cidade: null })
    await lerMercado({ tipo: "item", quartos: 3, valorMax: 4_000, tipoImovel: "apartment" })
    // Filtro de imóvel com desapego seria 400 no servidor: não vai na query.
    expect(chamada(comItem).caminho).toBe("/api/app/mercado?tipo=item")
  })

  it("leva busca, bairro, negócio e a faixa de preço de cada aba", async () => {
    const imovel = responder({ anuncios: [], proximo: null, cidade: null })
    await lerMercado({
      tipo: "property",
      q: "casa",
      bairro: "Centro",
      tipoNegocio: "sale",
      valorMax: 500_000,
    })
    expect(chamada(imovel).caminho).toBe(
      "/api/app/mercado?tipo=property&q=casa&bairro=Centro&valor_max=500000&tipo_negocio=sale",
    )

    // A faixa do desapego é em centavos e só vai na aba de item.
    const desapego = responder({ anuncios: [], proximo: null, cidade: null })
    await lerMercado({ tipo: "item", q: "mesa", precoMinCents: 10_000, precoMaxCents: 99_900 })
    expect(chamada(desapego).caminho).toBe(
      "/api/app/mercado?tipo=item&q=mesa&preco_min=10000&preco_max=99900",
    )
  })

  it("mantém os nulos do servidor sem virar zero", async () => {
    responder({
      anuncios: [{ ...ANUNCIO, tipo: "item", descricao: null, foto: null, quartos: null }],
      proximo: null,
      cidade: null,
    })
    const lista = await lerMercado({ tipo: "item" })
    const anuncio = lista.anuncios[0]
    expect(anuncio?.descricao).toBeNull()
    expect(anuncio?.foto).toBeNull()
    expect(anuncio?.quartos).toBeNull()
    expect(lista.cidade).toBeNull()
    expect(lista.proximo).toBeNull()
  })

  it("recusa corpo fora do contrato em vez de fingir lista vazia", async () => {
    responder({ anunciosDaCidade: [] })
    await expect(lerMercado({ tipo: "item" })).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it.each([
    ["sem id", { ...ANUNCIO, id: "" }],
    ["sem título", { ...ANUNCIO, titulo: null }],
    ["com tipo desconhecido", { ...ANUNCIO, tipo: "servico" }],
    ["com preço quebrado", { ...ANUNCIO, precoCents: "3200" }],
  ])("recusa item %s em vez de silenciar", async (_motivo, linha) => {
    responder({ anuncios: [linha], proximo: null, cidade: "Manaus" })
    await expect(lerMercado({ tipo: "property" })).rejects.toBeInstanceOf(FalhaDaApi)
  })
})

describe("filtros do desapego no servidor", () => {
  const VAZIA = { anuncios: [], proximo: null, cidade: null }

  it("leva categoria, condições e só doação na query do desapego", async () => {
    const buscar = responder(VAZIA)
    await lerMercado({
      tipo: "item",
      categoria: "casa_moveis",
      condicoes: ["new", "used"],
      somenteDoacao: true,
    })
    expect(chamada(buscar).caminho).toBe(
      "/api/app/mercado?tipo=item&categoria=casa_moveis&condicao=new&condicao=used&doacao=1",
    )
  })

  it("categoria vazia ou todos não vai, e filtro de desapego não vaza para imóvel", async () => {
    const vazia = responder(VAZIA)
    await lerMercado({ tipo: "item", categoria: "" })
    expect(chamada(vazia).caminho).toBe("/api/app/mercado?tipo=item")

    const todos = responder(VAZIA)
    await lerMercado({ tipo: "item", categoria: "todos", condicoes: [] })
    expect(chamada(todos).caminho).toBe("/api/app/mercado?tipo=item")

    const imovel = responder(VAZIA)
    await lerMercado({
      tipo: "property",
      categoria: "casa_moveis",
      condicoes: ["used"],
      somenteDoacao: true,
    })
    expect(chamada(imovel).caminho).toBe("/api/app/mercado?tipo=property")
  })

  it("precoMaxCents zero não se perde; precoMinCents zero também vai", async () => {
    const buscar = responder(VAZIA)
    await lerMercado({ tipo: "item", precoMaxCents: 0 })
    expect(chamada(buscar).caminho).toBe("/api/app/mercado?tipo=item&preco_max=0")

    const minimo = responder(VAZIA)
    await lerMercado({ tipo: "item", precoMinCents: 0, precoMaxCents: 0 })
    expect(chamada(minimo).caminho).toBe("/api/app/mercado?tipo=item&preco_min=0&preco_max=0")
  })

  it("lê retirada, prazo e marca doado só em vendido de valor zero", async () => {
    responder({
      anuncios: [
        {
          ...ANUNCIO,
          tipo: "item",
          status: "sold",
          precoCents: 0,
          retirada: "Na portaria",
          disponivelAte: "2027-01-15",
        },
        { ...ANUNCIO, tipo: "item", status: "sold", precoCents: 5000 },
        { ...ANUNCIO, tipo: "item", status: "active", precoCents: 0 },
        { ...ANUNCIO, tipo: "item", status: "closed", precoCents: 0 },
      ],
      proximo: null,
      cidade: "Manaus",
    })
    const lista = await lerMercado({ tipo: "item" })
    expect(lista.anuncios[0]).toMatchObject({
      retirada: "Na portaria",
      disponivelAte: "2027-01-15",
      doado: true,
    })
    expect(lista.anuncios[1]).toMatchObject({
      retirada: null,
      disponivelAte: null,
      doado: false,
    })
    expect(lista.anuncios[2]?.doado).toBe(false)
    expect(lista.anuncios[3]?.doado).toBe(false)
  })
})

describe("coleção Mudança (V1-005)", () => {
  const VAZIA = { anuncios: [], proximo: null, cidade: null }

  it("pergunta pela coleção e pelo mês só no desapego", async () => {
    const todos = responder(VAZIA)
    await lerMercado({ tipo: "item", colecao: "mudanca" })
    expect(chamada(todos).caminho).toBe("/api/app/mercado?tipo=item&colecao=mudanca")

    const umMes = responder(VAZIA)
    await lerMercado({ tipo: "item", colecao: "mudanca", mes: "05/2027" })
    expect(chamada(umMes).caminho).toBe("/api/app/mercado?tipo=item&colecao=mudanca&mes=05%2F2027")

    // Coleção num imóvel seria 400 no servidor: não vai na query.
    const imovel = responder(VAZIA)
    await lerMercado({ tipo: "property", colecao: "mudanca", mes: "05/2027" })
    expect(chamada(imovel).caminho).toBe("/api/app/mercado?tipo=property")
  })

  it("mês sem a coleção não sai (o servidor recusaria como contraditório)", async () => {
    const buscar = responder(VAZIA)
    await lerMercado({ tipo: "item", mes: "05/2027" })
    expect(chamada(buscar).caminho).toBe("/api/app/mercado?tipo=item")
  })

  it("lê o mês MM/AAAA e descarta qualquer outra forma, nunca mostra dia", async () => {
    responder({
      anuncios: [
        { ...ANUNCIO, tipo: "item", mesDaMudanca: "05/2027" },
        { ...ANUNCIO, tipo: "item", mesDaMudanca: "15/05/2027" },
        { ...ANUNCIO, tipo: "item", mesDaMudanca: "2027-05-15" },
        { ...ANUNCIO, tipo: "item" },
      ],
      proximo: null,
      cidade: null,
    })
    const lista = await lerMercado({ tipo: "item", colecao: "mudanca" })
    expect(lista.anuncios.map((anuncio) => anuncio.mesDaMudanca)).toEqual([
      "05/2027",
      null,
      null,
      null,
    ])
  })
})

describe("detalhe do anúncio", () => {
  it("lê dono, fotos e os campos de mercado", async () => {
    const buscar = responder({
      anuncio: {
        ...ANUNCIO,
        endereco: "Rua X, 100",
        donoNome: "Ricardo A.",
        fotos: ["https://exemplo.invalid/1"],
        meu: false,
        salvo: true,
      },
    })
    const anuncio = await buscarAnuncio("a1")
    expect(chamada(buscar).caminho).toBe("/api/app/mercado/a1")
    expect(anuncio.donoNome).toBe("Ricardo A.")
    expect(anuncio.fotos).toEqual(["https://exemplo.invalid/1"])
    expect(anuncio.salvo).toBe(true)
    expect(anuncio.meu).toBe(false)
    // O endereço chega e a tela mostra só quando o servidor o devolve.
    expect(anuncio.endereco).toBe("Rua X, 100")
  })

  it("dono sem nome é null, não 'Membro' inventado na porta", async () => {
    responder({
      anuncio: { ...ANUNCIO, donoNome: null, fotos: [], endereco: null },
    })
    const anuncio = await buscarAnuncio("a1")
    expect(anuncio.donoNome).toBeNull()
    expect(anuncio.fotos).toEqual([])
  })

  it("lê prazo, pagamento e as fotos com id que só o dono recebe", async () => {
    const extras = {
      naListaAte: "2026-12-30",
      pagamento: "pix",
      mexidoEm: "2026-12-20T12:00:00Z",
      fotosDoDono: [{ id: "f1", url: null }],
    }
    responder({ anuncio: { ...ANUNCIO, fotos: [], meu: true, ...extras } })
    expect(await buscarAnuncio("a1")).toMatchObject(extras)
    responder({ anuncio: { ...ANUNCIO, fotos: [], fotosDoDono: [{ url: "x" }] } })
    await expect(buscarAnuncio("a1")).rejects.toMatchObject({ codigo: "indisponivel" })
  })

  it("fotos quebrado é falha de contrato", async () => {
    responder({ anuncio: { ...ANUNCIO, fotos: [42] } })
    await expect(buscarAnuncio("a1")).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("lê retirada e prazo do detalhe; ausentes valem null", async () => {
    responder({
      anuncio: {
        ...ANUNCIO,
        fotos: [],
        retirada: "Em casa",
        disponivelAte: "2027-01-15",
      },
    })
    const anuncio = await buscarAnuncio("a1")
    expect(anuncio.retirada).toBe("Em casa")
    expect(anuncio.disponivelAte).toBe("2027-01-15")

    responder({ anuncio: { ...ANUNCIO, fotos: [] } })
    const sem = await buscarAnuncio("a1")
    expect(sem.retirada).toBeNull()
    expect(sem.disponivelAte).toBeNull()
  })
})

describe("interesse", () => {
  it("abre pelo POST com corpo vazio e devolve a conversa", async () => {
    const buscar = responder({ conversaId: "c1" })
    await expect(abrirInteresse("a1")).resolves.toBe("c1")
    const { caminho, init } = chamada(buscar)
    expect(caminho).toBe("/api/app/mercado/a1/interesse")
    expect(init.method).toBe("POST")
    expect(JSON.parse(String(init.body))).toEqual({})
  })

  it("sessão vencida chega como código de sessão", async () => {
    responder({ erro: "sem-sessao" }, 401)
    await expect(abrirInteresse("a1")).rejects.toMatchObject({ codigo: "sem-sessao" })
  })

  it("servidor fora chega como indisponibilidade, com a mensagem dele", async () => {
    responder({ erro: "indisponivel", mensagem: "O Mercado está fora no momento." }, 503)
    const falha = (await abrirInteresse("a1").catch((erro: unknown) => erro)) as FalhaDaApi
    expect(falha.codigo).toBe("indisponivel")
    expect(falha.mensagem).toBe("O Mercado está fora no momento.")
  })
})

describe("salvar anúncio (marcador persistido)", () => {
  it("a lista diz o marcador que o servidor devolveu", async () => {
    responder({ anuncios: [{ ...ANUNCIO, salvo: true }], proximo: null, cidade: "Manaus" })
    const lista = await lerMercado({ tipo: "property" })
    expect(lista.anuncios[0]?.salvo).toBe(true)
  })

  it("item sem o campo continua não salvo (campo aditivo, sem quebrar)", async () => {
    responder({ anuncios: [ANUNCIO], proximo: null, cidade: "Manaus" })
    const lista = await lerMercado({ tipo: "property" })
    expect(lista.anuncios[0]?.salvo).toBe(false)
  })

  it("salvar é POST no caminho do marcador, sem corpo", async () => {
    const buscar = responder({ salvo: true })
    await marcarSalvoAnuncio("a1", true)
    const { caminho, init } = chamada(buscar)
    expect(caminho).toBe("/api/app/mercado/a1/salvo")
    expect(init.method).toBe("POST")
    expect(init.body).toBeUndefined()
  })

  it("dessalvar é DELETE no mesmo caminho", async () => {
    const buscar = responder({ salvo: false })
    await marcarSalvoAnuncio("a1", false)
    const { caminho, init } = chamada(buscar)
    expect(caminho).toBe("/api/app/mercado/a1/salvo")
    expect(init.method).toBe("DELETE")
  })

  it("a recusa do marcador chega como falha tipada, com o texto do servidor", async () => {
    responder({ erro: "recusado", mensagem: "Sua conta não pode salvar este anúncio." }, 403)
    const falha = (await marcarSalvoAnuncio("a1", true).catch(
      (erro: unknown) => erro,
    )) as FalhaDaApi
    expect(falha.codigo).toBe("recusado")
    expect(falha.mensagem).toBe("Sua conta não pode salvar este anúncio.")
  })

  it("os salvos são pedidos pela aba e pelo cursor", async () => {
    const buscar = responder({ anuncios: [], proximo: null })
    await listarAnunciosSalvos({ tipo: "property", depois: "2026-11-01T12:00:00.000Z|a1" })
    expect(chamada(buscar).caminho).toBe(
      "/api/app/mercado/salvos?tipo=property&depois=2026-11-01T12%3A00%3A00.000Z%7Ca1",
    )
  })

  it("a lista de salvos traz o shape completo e o cursor", async () => {
    responder({ anuncios: [{ ...ANUNCIO, salvo: true }], proximo: "2026-11-01T12:00:00.000Z|a1" })
    const lista = await listarAnunciosSalvos({ tipo: "property" })
    expect(lista.anuncios[0]).toMatchObject({
      id: "a1",
      titulo: "Apartamento 3 quartos",
      precoCents: 320_000,
      salvo: true,
    })
    expect(lista.proximo).toBe("2026-11-01T12:00:00.000Z|a1")
  })

  it("lista de salvos fora do contrato falha alto, não vira lista vazia", async () => {
    responder({ salvos: [] })
    await expect(listarAnunciosSalvos({ tipo: "item" })).rejects.toBeInstanceOf(FalhaDaApi)
  })
})

describe("gerenciar o próprio anúncio (editar e situação)", () => {
  const DADOS = {
    titulo: "Mesa de jantar",
    bairro: "Centro",
    preco: "450",
    descricao: "Mesa em bom estado, retirada no Centro.",
    categoria: "casa_moveis",
    condicao: "used",
  }

  it("grava a edição por PATCH no caminho do anúncio", async () => {
    const buscar = responder({ anuncio: { id: "a1" } })
    await editarDesapego("a1", DADOS)
    const { caminho, init } = chamada(buscar)
    expect(caminho).toBe("/api/app/mercado/a1")
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(String(init.body))).toEqual(DADOS)
  })

  it("preço com ponto vira vírgula (a validação é a da web) e foto vira base64", async () => {
    const buscar = responder({ anuncio: { id: "a1" } })
    await editarDesapego("a1", {
      ...DADOS,
      preco: "450.50",
      fotos: [{ id: "f2" }, { nova: "data:image/png;base64,aGVsbG8=" }],
      pagamento: "pix",
    })
    const corpo = JSON.parse(String(chamada(buscar).init.body)) as Record<string, unknown>
    expect(corpo["preco"]).toBe("450,50")
    expect(corpo["fotos"]).toEqual([{ id: "f2" }, { tipo: "image/png", conteudo: "aGVsbG8=" }])
    expect(corpo["pagamento"]).toBe("pix")
  })

  it("retirada e prazo vão no PATCH quando presentes, e ausentes preservam o gravado", async () => {
    const buscar = responder({ anuncio: { id: "a1" } })
    await editarDesapego("a1", {
      ...DADOS,
      retirada: "Na portaria",
      disponivelAte: "2027-01-15",
    })
    expect(JSON.parse(String(chamada(buscar).init.body))).toMatchObject({
      retirada: "Na portaria",
      disponivelAte: "2027-01-15",
    })

    const sem = responder({ anuncio: { id: "a1" } })
    await editarDesapego("a1", DADOS)
    const corpo = JSON.parse(String(chamada(sem).init.body)) as Record<string, unknown>
    expect(corpo).not.toHaveProperty("retirada")
    expect(corpo).not.toHaveProperty("disponivelAte")

    // Vazio vai de propósito: é como a pessoa apaga o gravado.
    const limpar = responder({ anuncio: { id: "a1" } })
    await editarDesapego("a1", { ...DADOS, retirada: "", disponivelAte: "" })
    expect(JSON.parse(String(chamada(limpar).init.body))).toMatchObject({
      retirada: "",
      disponivelAte: "",
    })
  })

  it("sem foto escolhida o corpo não fala de foto — as atuais continuam", async () => {
    const buscar = responder({ anuncio: { id: "a1" } })
    await editarDesapego("a1", { ...DADOS, fotos: undefined } as never)
    expect(JSON.parse(String(chamada(buscar).init.body))).not.toHaveProperty("fotos")
  })

  it("data URL que não é imagem é recusada antes de sair", async () => {
    const buscar = responder({})
    await expect(
      editarDesapego("a1", { ...DADOS, fotos: [{ nova: "data:text/html;base64,abc=" }] }),
    ).rejects.toMatchObject({ codigo: "invalido" })
    expect(buscar).not.toHaveBeenCalled()
  })

  it("renovar chama a rota própria e devolve o prazo novo", async () => {
    const buscar = responder({ naListaAte: "2027-01-10", renovado: true })
    expect(await renovarAnuncio("a1")).toEqual({ naListaAte: "2027-01-10", renovado: true })
    const { caminho, init } = chamada(buscar)
    expect(caminho).toBe("/api/app/mercado/a1/renovar")
    expect(init.method).toBe("POST")
  })

  it("campos do servidor em erro chegam como dados inválidos", async () => {
    responder({ erro: "dados-invalidos", mensagem: "Revise os dados." }, 400)
    const falha = (await editarDesapego("a1", DADOS).catch((erro: unknown) => erro)) as FalhaDaApi
    expect(falha.codigo).toBe("invalido")
    expect(falha.motivoDoServidor).toBe("dados-invalidos")
    expect(falha.mensagem).toBe("Revise os dados.")
  })

  it("muda a situação pela rota própria e devolve a situação nova", async () => {
    const buscar = responder({ status: "paused" })
    await expect(mudarSituacao("a1", "pause")).resolves.toBe("paused")
    const { caminho, init } = chamada(buscar)
    expect(caminho).toBe("/api/app/mercado/a1/situacao")
    expect(init.method).toBe("POST")
    expect(JSON.parse(String(init.body))).toEqual({ acao: "pause" })
  })

  it("passagem recusada chega como conflito, com a mensagem do servidor", async () => {
    responder({ erro: "estado-invalido", mensagem: "Não é possível agora." }, 409)
    const falha = (await mudarSituacao("a1", "reactivate").catch(
      (erro: unknown) => erro,
    )) as FalhaDaApi
    expect(falha.codigo).toBe("conflito")
    expect(falha.mensagem).toBe("Não é possível agora.")
  })

  it("situação que não vem é falha de contrato, não sucesso silencioso", async () => {
    responder({})
    await expect(mudarSituacao("a1", "pause")).rejects.toBeInstanceOf(FalhaDaApi)
  })
})

describe("anunciar e editar imóvel", () => {
  const IMOVEL = {
    title: "Apartamento 2 quartos no Centro",
    deal: "rent" as const,
    propertyType: "apartment" as const,
    valor: "1800",
    bedrooms: "2",
    areaM2: "62",
    description: "Próximo ao comércio.",
    neighborhood: "Centro",
  }

  it("publica pelo POST com kind property e o valor no lado do negócio", async () => {
    const buscar = responder({ anuncio: { id: "p9" } }, 201)
    const id = await publicarImovel({ ...IMOVEL, vagas: "1", address: "" })
    expect(id).toBe("p9")
    const { caminho, init } = chamada(buscar)
    expect(caminho).toBe("/api/app/mercado")
    expect(init.method).toBe("POST")
    expect(JSON.parse(String(init.body))).toEqual({
      kind: "property",
      title: IMOVEL.title,
      deal: "rent",
      propertyType: "apartment",
      rent: "1800",
      salePrice: "",
      bedrooms: "2",
      areaM2: "62",
      description: "Próximo ao comércio.",
      neighborhood: "Centro",
      address: "",
      parkingSpots: "1",
    })
  })

  it("venda manda o preço em salePrice, e o aluguel vai vazio", async () => {
    const buscar = responder({ anuncio: { id: "p9" } }, 201)
    await publicarImovel({ ...IMOVEL, deal: "sale", valor: "450000", vagas: "1" })
    const corpo = JSON.parse(String(chamada(buscar).init.body)) as Record<string, unknown>
    expect(corpo["salePrice"]).toBe("450000")
    expect(corpo["rent"]).toBe("")
  })

  it("a edição não manda endereço, vagas nem o que a lista não mostra", async () => {
    const buscar = responder({ anuncio: { id: "p9" } })
    await editarImovel("p9", IMOVEL)
    const { caminho, init } = chamada(buscar)
    expect(caminho).toBe("/api/app/mercado/p9")
    expect(init.method).toBe("PATCH")
    const corpo = JSON.parse(String(init.body)) as Record<string, unknown>
    expect(corpo).not.toHaveProperty("address")
    expect(corpo).not.toHaveProperty("parkingSpots")
    expect(corpo).not.toHaveProperty("kind")
    expect(corpo["rent"]).toBe("1800")
  })

  it("resposta sem id é falha de contrato, nunca publicação fingida", async () => {
    responder({})
    await expect(publicarImovel({ ...IMOVEL, vagas: "1" })).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("recusa do servidor chega com o texto para a pessoa", async () => {
    responder({ erro: "dados-invalidos", mensagem: "Revise os dados do anúncio." }, 400)
    const falha = (await editarImovel("p9", IMOVEL).catch((erro: unknown) => erro)) as FalhaDaApi
    expect(falha.codigo).toBe("invalido")
    expect(falha.mensagem).toBe("Revise os dados do anúncio.")
  })
})

describe("página pedida pela URL", () => {
  it("persegue o cursor até a página e devolve aquela página", async () => {
    const buscar = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            anuncios: [{ ...ANUNCIO, id: "p1" }],
            proximo: "2026-11-01T12:00:00.000Z|p1",
            cidade: "Manaus",
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ anuncios: [{ ...ANUNCIO, id: "p2" }], proximo: null, cidade: "Manaus" }),
          { status: 200 },
        ),
      )
    vi.stubGlobal("fetch", buscar)
    const lista = await lerMercado({ tipo: "property", pagina: 2 })
    const segunda = buscar.mock.calls[1] as unknown as [string]
    expect(String(segunda[0])).toContain("depois=")
    expect(lista.anuncios.map((anuncio) => anuncio.id)).toEqual(["p2"])
  })

  it("página além do fim devolve a última página real, nunca lista vazia fingida", async () => {
    const buscar = responder({
      anuncios: [{ ...ANUNCIO, id: "p1" }],
      proximo: null,
      cidade: "Manaus",
    })
    const lista = await lerMercado({ tipo: "property", pagina: 9 })
    expect(buscar).toHaveBeenCalledTimes(1)
    expect(lista.anuncios.map((anuncio) => anuncio.id)).toEqual(["p1"])
  })

  it("pagina 1 (ou ausente) é uma chamada só, como sempre foi", async () => {
    const buscar = responder({ anuncios: [], proximo: null, cidade: null })
    await lerMercado({ tipo: "item" })
    expect(buscar).toHaveBeenCalledTimes(1)
    expect(chamada(buscar).caminho).toBe("/api/app/mercado?tipo=item")
  })
})

describe("escopo da jornada", () => {
  const raiz = fileURLToPath(new URL("../", import.meta.url))
  const fonte = (caminho: string) => readFileSync(join(raiz, caminho), "utf8")

  it("a porta do Mercado não conhece o índice da demonstração", () => {
    const modulo = fonte("lib/dados/mercado.ts")
    expect(modulo).not.toContain(`from "@/lib/dados"`)
    expect(modulo).not.toContain(`from "../dados"`)
  })
})
