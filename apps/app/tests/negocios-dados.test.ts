import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  buscarNegocio,
  buscarPedido,
  CATEGORIAS_DO_RELATO,
  criarMinhaFicha,
  criarPedido,
  enviarRelato,
  lerMinhaFicha,
  lerNegocios,
  lerPedidos,
  moverServico,
  mudarPedido,
  mudarSalvo,
  publicarFoto,
  publicarServico,
  removerServico,
  salvarMinhaFicha,
  salvarMinhaFichaDePrestador,
  solicitarReivindicacao,
} from "@/lib/dados/negocios"

const negocio = {
  id: "n1",
  nome: "Climatiza",
  categoria: "assistencia_tecnica",
  categoriaNome: "Assistência técnica",
  descricao: null,
  reivindicado: true,
  indicacoes: 0,
}
const pedido = {
  id: "p1",
  negocioId: "n1",
  negocioNome: "Climatiza",
  categoriaNome: "Assistência técnica",
  descricao: "Limpar o ar",
  quando: null,
  situacao: "open",
  // RUN-179: o payload do pedido ganhou bairro e distância (campos aditivos).
  bairro: null,
  distanciaMetros: null,
  criadoEm: "2026-11-05T12:00:00Z",
  atualizadoEm: "2026-11-05T12:00:00Z",
  conversaId: null,
  lado: "solicitante",
}

function responder(corpo: unknown, status = 200) {
  const fetch = vi.fn(
    async (_caminho: string, _init: RequestInit) => new Response(JSON.stringify(corpo), { status }),
  )
  vi.stubGlobal("fetch", fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

describe("porta de negócios e pedidos", () => {
  it("lê categorias, cidade e lista com filtros e cancelamento", async () => {
    const fetch = responder({
      negocios: [negocio],
      categorias: [{ id: "assistencia_tecnica", nome: "Assistência técnica" }],
      cidade: "Manaus",
      proximo: "n2",
    })
    const controle = new AbortController()
    const dados = await lerNegocios({
      categoria: "assistencia_tecnica",
      depois: "n1",
      signal: controle.signal,
    })
    expect(dados.negocios[0]?.nome).toBe("Climatiza")
    expect(dados.cidade).toBe("Manaus")
    expect(dados.proximo).toBe("n2")
    expect(fetch).toHaveBeenCalledWith(
      "/api/app/negocios?categoria=assistencia_tecnica&depois=n1",
      expect.objectContaining({ signal: controle.signal, credentials: "include" }),
    )
  })

  it("lê ficha e serviços reais, sem inventar foto", async () => {
    const fetch = responder({
      negocio: {
        ...negocio,
        cidade: "Manaus",
        podePedir: true,
        salvo: false,
        instagram: null,
        linkExterno: null,
        telefone: null,
        telefoneSecundario: null,
        servicos: [{ id: "s1", titulo: "Limpeza", descricao: null, precoCentavos: null }],
        horario: null,
        bairros: [],
        fotos: [],
      },
    })
    const dados = await buscarNegocio("id/com barra")
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/app/negocios/id%2Fcom%20barra")
    expect(dados.servicos[0]?.titulo).toBe("Limpeza")
    expect(dados.fotos).toEqual([])
  })

  it("confirma o estado salvo pelo servidor e preserva falhas", async () => {
    const fetch = responder({ salvo: true })
    await expect(mudarSalvo("n1", true)).resolves.toBe(true)
    expect(fetch).toHaveBeenCalledWith(
      "/api/app/negocios/n1/salvo",
      expect.objectContaining({ method: "POST" }),
    )
    responder({ salvo: false })
    await expect(mudarSalvo("n1", false)).resolves.toBe(false)
    responder({ salvo: false })
    await expect(mudarSalvo("n1", true)).rejects.toBeInstanceOf(FalhaDaApi)
    responder({}, 503)
    await expect(mudarSalvo("n1", false)).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("envia solicitação e mantém falhas de escrita", async () => {
    const fetch = responder({ recebido: true }, 202)
    const dados = {
      tipo: "remover" as const,
      contato: "+5592999999999",
      mensagem: "Sou responsável",
    }
    await solicitarReivindicacao("n/1", dados)
    expect(fetch).toHaveBeenCalledWith(
      "/api/app/negocios/n%2F1/reivindicacao",
      expect.objectContaining({ method: "POST", body: JSON.stringify(dados) }),
    )
    responder({ erro: "indisponivel" }, 503)
    await expect(solicitarReivindicacao("n1", dados)).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("recusa situação ou indicações inválidas", async () => {
    responder({
      negocios: [{ ...negocio, reivindicado: "sim" }],
      categorias: [],
      cidade: "Manaus",
      proximo: null,
    })
    await expect(lerNegocios()).rejects.toBeInstanceOf(FalhaDaApi)
    responder({
      negocios: [{ ...negocio, indicacoes: -1 }],
      categorias: [],
      cidade: "Manaus",
      proximo: null,
    })
    await expect(lerNegocios()).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it("escreve uma vez e retorna o pedido confirmado pelo servidor", async () => {
    const fetch = responder({ pedido }, 201)
    const controle = new AbortController()
    const dados = { descricao: "Limpar o ar", quando: "", chave: "mesmo-envio", cep: "" }
    await expect(criarPedido("n1", dados, { signal: controle.signal })).resolves.toEqual(pedido)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(
      "/api/app/negocios/n1/pedidos",
      expect.objectContaining({
        method: "POST",
        signal: controle.signal,
        body: JSON.stringify(dados),
      }),
    )
  })

  it("lista e consulta o próprio pedido com a porta única", async () => {
    const fetch = responder({ pedidos: [pedido], proximo: null })
    await expect(lerPedidos({ depois: "p0" })).resolves.toMatchObject({
      pedidos: [pedido],
      proximo: null,
    })
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/app/pedidos?depois=p0")
    responder({ pedido })
    await expect(buscarPedido("p1")).resolves.toEqual(pedido)
  })

  it.each([
    ["lista sem lista", () => lerNegocios(), {}],
    ["lista sem cidade", () => lerNegocios(), { negocios: [], categorias: [], proximo: null }],
    [
      "item incompleto",
      () => lerNegocios(),
      { negocios: [{ id: "n1" }], categorias: [], cidade: "Manaus", proximo: null },
    ],
    ["categorias ausentes", () => lerNegocios(), { negocios: [], cidade: "Manaus", proximo: null }],
    [
      "ficha sem serviços",
      () => buscarNegocio("n1"),
      { negocio: { ...negocio, cidade: "Manaus", podePedir: true } },
    ],
    [
      "pedido sem situação",
      () => buscarPedido("p1"),
      { pedido: { ...pedido, situacao: undefined } },
    ],
    ["pedido sem lado", () => buscarPedido("p1"), { pedido: { ...pedido, lado: undefined } }],
    // RUN-179: bairro e distância são parte do contrato; ausência é falha de
    // contrato, não "sem localização" (foi o que derrubou dois specs no CI).
    ["pedido sem bairro", () => buscarPedido("p1"), { pedido: { ...pedido, bairro: undefined } }],
    [
      "pedido sem distância",
      () => buscarPedido("p1"),
      { pedido: { ...pedido, distanciaMetros: undefined } },
    ],
    [
      "situação desconhecida",
      () => buscarPedido("p1"),
      { pedido: { ...pedido, situacao: "inventada" } },
    ],
    ["lista de pedidos quebrada", () => lerPedidos(), { pedidos: "quebrado" }],
    [
      "criação sem confirmação",
      () => criarPedido("n1", { descricao: "Limpar", quando: "", chave: "k", cep: "" }),
      {},
    ],
  ] as const)("%s falha alto em vez de virar vazio ou sucesso", async (_nome, chamar, corpo) => {
    responder(corpo)
    await expect(chamar()).rejects.toBeInstanceOf(FalhaDaApi)
  })

  it.each([401, 403, 404, 503])("preserva erro %s na leitura", async (status) => {
    responder({ erro: "negado" }, status)
    await expect(buscarNegocio("n1")).rejects.toMatchObject({ status })
  })

  it("falha de escrita não vira pedido otimista nem repete envio", async () => {
    const fetch = responder({ erro: "escrita-indisponivel" }, 503)
    await expect(
      criarPedido("n1", { descricao: "Limpar", quando: "", chave: "mesma-chave", cep: "" }),
    ).rejects.toMatchObject({ codigo: "indisponivel" })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("deixa cancelamento chegar à tela sem convertê-lo em falha", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("Cancelado", "AbortError")
      }),
    )
    await expect(lerPedidos()).rejects.toMatchObject({ name: "AbortError" })
  })

  it("pede a fila pelo lado e a página pelo cursor, no servidor", async () => {
    const fetch = responder({ pedidos: [], proximo: null })
    await lerPedidos({ lado: "recebidos", depois: "p9" })
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/app/pedidos?lado=recebidos&depois=p9")
  })
})

const ficha = {
  id: "n1",
  nome: "Climatiza",
  categoria: "assistencia_tecnica",
  categoriaNome: "Assistência técnica",
  descricao: "Instalação",
  servicos: [{ id: "s1", titulo: "Limpeza", descricao: null, precoCentavos: null }],
  fotos: [{ id: "f1", url: "https://midia.example.invalid/assinada", legenda: "Trabalho" }],
  horario: null,
    semana: null,
  bairros: [],
  modos: [],
  pagamentos: [],
  pausa: null,
}

describe("porta do negócio próprio (F07 RUN-177)", () => {
  it("lê a ficha do dono com as categorias do servidor, e o vazio sem ficha", async () => {
    const fetch = responder({
      negocio: ficha,
      categorias: [{ id: "assistencia_tecnica", nome: "Assistência técnica" }],
      tipoDaConta: "membro",
    })
    const lida = await lerMinhaFicha()
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/app/negocio")
    expect(lida.ficha?.servicos[0]?.titulo).toBe("Limpeza")
    expect(lida.ficha?.fotos[0]?.url).toContain("assinada")
    expect(lida.categorias[0]?.nome).toBe("Assistência técnica")
    expect(lida.tipoDaConta).toBe("membro")

    responder({ negocio: null, categorias: [], tipoDaConta: "membro" })
    await expect(lerMinhaFicha()).resolves.toEqual({
      ficha: null,
      categorias: [],
      tipoDaConta: "membro",
    })
  })

  it("conta de prestador lê o tipo e grava a ficha pela rota do prestador", async () => {
    const fetch = responder({ negocio: ficha, categorias: [], tipoDaConta: "prestador" })
    const lida = await lerMinhaFicha()
    expect(lida.tipoDaConta).toBe("prestador")

    await salvarMinhaFichaDePrestador({
      nome: "Climatiza",
      categoria: "assistencia_tecnica",
      descricao: "",
    })
    expect(fetch.mock.calls[1]?.[0]).toBe("/api/app/prestador/ficha")
    expect(fetch.mock.calls[1]?.[1]).toMatchObject({ method: "PATCH" })
  })

  it("cria e edita a ficha por POST e PATCH, sem id no corpo", async () => {
    const fetch = responder({ negocio: ficha, categorias: [] }, 201)
    await expect(
      criarMinhaFicha({ nome: "Climatiza", categoria: "assistencia_tecnica", descricao: "" }),
    ).resolves.toEqual(ficha)
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({ method: "POST" })

    await salvarMinhaFicha({ nome: "Climatiza", categoria: "assistencia_tecnica", descricao: "" })
    expect(fetch.mock.calls[1]?.[0]).toBe("/api/app/negocio")
    expect(fetch.mock.calls[1]?.[1]).toMatchObject({ method: "PATCH" })
  })

  it("publica, move e remove serviço sempre com a lista ordenada de volta", async () => {
    const fetch = responder({ servicos: ficha.servicos }, 201)
    await expect(publicarServico({ titulo: "Limpeza", descricao: "" })).resolves.toEqual(
      ficha.servicos,
    )
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/app/negocio/catalogo")

    await moverServico("s1", "cima")
    expect(fetch.mock.calls[1]?.[0]).toBe("/api/app/negocio/catalogo/s1")
    expect(fetch.mock.calls[1]?.[1]).toMatchObject({ method: "PATCH", body: '{"direcao":"cima"}' })

    await removerServico("s1")
    expect(fetch.mock.calls[2]?.[1]).toMatchObject({ method: "DELETE" })
  })

  it("envia a foto como formulário, sem content-type de JSON", async () => {
    const fetch = responder({ fotos: ficha.fotos }, 201)
    const arquivo = new File([new Uint8Array([1, 2, 3])], "foto.png", { type: "image/png" })
    await expect(publicarFoto(arquivo, " Trabalho ")).resolves.toEqual(ficha.fotos)
    const envio = fetch.mock.calls[0]?.[1] as RequestInit
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/app/negocio/fotos")
    expect(envio.method).toBe("POST")
    expect(envio.body).toBeInstanceOf(FormData)
    expect((envio.body as FormData).get("legenda")).toBe("Trabalho")
    expect(envio.headers).not.toHaveProperty("content-type")
  })

  it("cancela e encerra com a ação no corpo e a situação relida do servidor", async () => {
    const encerrado = { ...pedido, situacao: "closed", lado: "dono" }
    const fetch = responder({ pedido: encerrado })
    await expect(mudarPedido("p1", "encerrar")).resolves.toEqual(encerrado)
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/app/pedidos/p1")
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({ method: "PATCH", body: '{"acao":"encerrar"}' })
  })

  it("ficha fora do contrato falha alto em vez de inventar página", async () => {
    responder({ negocio: { id: "n1" }, categorias: [] })
    await expect(lerMinhaFicha()).rejects.toBeInstanceOf(FalhaDaApi)
  })
})

describe("relato privado sobre um negócio (V1-005)", () => {
  it("envia só categoria e explicação, sem autor, e devolve apenas o id", async () => {
    const fetch = responder({ relato: { id: "r1" } }, 201)
    await expect(
      enviarRelato("n 1", { categoria: "conduta", explicacao: "  tratou mal  " }),
    ).resolves.toBe("r1")
    expect(fetch).toHaveBeenCalledTimes(1)
    const [caminho, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(caminho).toBe("/api/app/negocios/n%201/relatos")
    expect(init.method).toBe("POST")
    expect(JSON.parse(String(init.body))).toEqual({
      categoria: "conduta",
      explicacao: "tratou mal",
    })
  })

  it("resposta sem id é falha de contrato, nunca relato fingido", async () => {
    responder({ relato: {} }, 201)
    await expect(
      enviarRelato("n1", { categoria: "seguranca", explicacao: "" }),
    ).rejects.toMatchObject({ codigo: "indisponivel" })
  })

  it("a duplicata chega como conflito e não repete o envio", async () => {
    const fetch = responder({ erro: "ja-relatado" }, 409)
    await expect(enviarRelato("n1", { categoria: "outro", explicacao: "" })).rejects.toBeInstanceOf(
      FalhaDaApi,
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("as categorias são as cinco do banco e só a segurança é descrita como a que oculta", () => {
    expect(CATEGORIAS_DO_RELATO.map((categoria) => categoria.valor)).toEqual([
      "seguranca",
      "conduta",
      "assedio",
      "cobranca",
      "outro",
    ])
    for (const categoria of CATEGORIAS_DO_RELATO) {
      expect(categoria.ajuda).not.toMatch(/ocult|remov|banid|suspens/i)
    }
  })
})
