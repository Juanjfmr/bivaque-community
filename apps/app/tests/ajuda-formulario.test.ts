import { ASSUNTOS_DE_AJUDA } from "@bivaque/contracts/ajuda"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { ASSUNTOS_DO_PEDIDO, PERGUNTAS_DE_AJUDA } from "@/src/ajuda/conteudo"
import { tentarEnviarPedidoDeAjuda } from "@/src/ajuda/envio"
import { mensagemDeFalhaDeAjuda, SEM_CONEXAO_AJUDA } from "@/src/ajuda/falha"
import {
  atributosDoErroDoAssunto,
  campoDoPrimeiroErro,
  chaveDoEnvio,
  novaChaveDeAjuda,
  validarPedidoDeAjuda,
} from "@/src/ajuda/formulario"
import { criarGuardaDeEnvio } from "@/src/perguntas/envio"

afterEach(() => vi.unstubAllGlobals())

describe("assuntos e perguntas da Ajuda", () => {
  it("os assuntos seguem a ordem e os valores do contrato", () => {
    expect(ASSUNTOS_DO_PEDIDO.map((item) => item.valor)).toEqual([...ASSUNTOS_DE_AJUDA])
    expect(ASSUNTOS_DO_PEDIDO.map((item) => item.rotulo)).toEqual([
      "Não consigo entrar",
      "Algo não funciona",
      "Golpe ou abuso",
      "Minha conta e meus dados",
      "Dúvida ou sugestão",
    ])
  })

  it("as perguntas prontas não prometem o que o app não faz", () => {
    const respostas = PERGUNTAS_DE_AJUDA.map((item) => item.resposta).join(" ")
    expect(respostas).not.toContain("48 horas")
    expect(respostas).not.toContain("três pontinhos")
    expect(respostas).not.toContain("e sai sozinho")
    expect(respostas).toContain("7 dias")
  })

  it("a resposta pronta sobre corrigir informação inclui a saída quando o botão não aparece", () => {
    const respostas = PERGUNTAS_DE_AJUDA.map((item) => item.resposta)
    const comCorrigir = respostas.filter((resposta) => resposta.includes("Corrigir informação"))
    expect(comCorrigir.length).toBeGreaterThan(0)
    for (const resposta of comCorrigir) {
      expect(resposta).toContain("Se o botão não aparecer, use Falar com a gente")
    }
  })

  it("a resposta de sem internet e o texto offline dizem a verdade também sem conta", () => {
    const semInternet = PERGUNTAS_DE_AJUDA.find((item) =>
      item.pergunta.startsWith("Fiquei sem internet"),
    )
    expect(semInternet?.resposta).toContain("com conta")
    expect(semInternet?.resposta).toContain("sem conta")
    expect(SEM_CONEXAO_AJUDA).toBe(
      "Você está sem internet. O texto continua aqui; envie quando a internet voltar.",
    )
  })
})

describe("validação do pedido com o contrato", () => {
  it("aponta assunto, texto e contato na ordem, e o primeiro campo a focar", () => {
    const vazio = validarPedidoDeAjuda({ assunto: "", texto: "", contato: "", comConta: false })
    expect(vazio).toEqual({
      ok: false,
      erros: {
        assunto: "Escolha sobre o que é.",
        texto: "Conte um pouco mais, para a gente entender.",
        contato: "Deixe um e-mail ou um telefone com DDD para respondermos.",
      },
      primeiro: "assunto",
    })
    expect(campoDoPrimeiroErro({ texto: "x", contato: "y" })).toBe("texto")
    expect(campoDoPrimeiroErro({})).toBeNull()
  })

  it("com conta aceita sem contato e devolve os dados aparados", () => {
    const resultado = validarPedidoDeAjuda({
      assunto: "defeito",
      texto: "  O botão não abre.  ",
      contato: "",
      comConta: true,
    })
    expect(resultado).toEqual({
      ok: true,
      dados: { assunto: "defeito", texto: "O botão não abre.", contato: null },
    })
  })

  it("sem conta exige contato com DDD ou e-mail válido; CPF é recusado até no e-mail", () => {
    const assunto = "entrar"
    const texto = "Não consigo entrar com o meu e-mail."
    expect(validarPedidoDeAjuda({ assunto, texto, contato: "", comConta: false })).toMatchObject({
      ok: false,
      erros: { contato: "Deixe um e-mail ou um telefone com DDD para respondermos." },
    })
    expect(
      validarPedidoDeAjuda({ assunto, texto, contato: "telefone", comConta: false }),
    ).toMatchObject({ ok: false, erros: { contato: "Escreva um e-mail ou um telefone com DDD." } })
    expect(
      validarPedidoDeAjuda({ assunto, texto, contato: "123.456.789-09", comConta: false }),
    ).toMatchObject({
      ok: false,
      erros: { contato: "Escreva o telefone com o DDD entre parênteses." },
    })
    expect(
      validarPedidoDeAjuda({ assunto, texto, contato: "52998224725", comConta: false }),
    ).toMatchObject({
      ok: false,
      erros: { contato: "Escreva o telefone com o DDD entre parênteses." },
    })
    expect(
      validarPedidoDeAjuda({ assunto, texto, contato: "12345678909@exemplo.com", comConta: false }),
    ).toMatchObject({
      ok: false,
      erros: { contato: "Escreva um e-mail ou um telefone com DDD." },
    })
    expect(
      validarPedidoDeAjuda({ assunto, texto, contato: "(52) 99822-4725", comConta: false }),
    ).toEqual({
      ok: true,
      dados: { assunto, texto, contato: "(52) 99822-4725" },
    })
    expect(
      validarPedidoDeAjuda({ assunto, texto, contato: "ajuda@exemplo.com", comConta: false }),
    ).toMatchObject({ ok: true, dados: { contato: "ajuda@exemplo.com" } })
  })

  it("o erro do assunto liga o grupo de rádios ao aviso e marca inválido", () => {
    expect(atributosDoErroDoAssunto(true)).toEqual({
      "aria-describedby": "ajuda-assunto-erro",
      "aria-invalid": true,
    })
    expect(atributosDoErroDoAssunto(false)).toEqual({})
  })

  it("texto curto, assunto fora do contrato e texto comprido são recusados", () => {
    expect(
      validarPedidoDeAjuda({ assunto: "outro", texto: "curto", contato: "", comConta: true }),
    ).toMatchObject({ ok: false, erros: { texto: "Conte um pouco mais, para a gente entender." } })
    expect(
      validarPedidoDeAjuda({
        assunto: "inventado",
        texto: "Mensagem com tamanho bom.",
        contato: "",
        comConta: true,
      }),
    ).toMatchObject({ ok: false, erros: { assunto: "Escolha sobre o que é." } })
    expect(
      validarPedidoDeAjuda({
        assunto: "outro",
        texto: "a".repeat(1001),
        contato: "",
        comConta: true,
      }),
    ).toMatchObject({ ok: false, erros: { texto: "Escreva até 1000 caracteres." } })
  })

  it("na sessão desconhecida o contato é opcional, mas quando vem precisa ser válido", () => {
    const assunto = "defeito"
    const texto = "O botão de enviar não funciona."
    expect(
      validarPedidoDeAjuda({
        assunto,
        texto,
        contato: "",
        comConta: false,
        contatoOpcional: true,
      }),
    ).toEqual({ ok: true, dados: { assunto, texto, contato: null } })
    expect(
      validarPedidoDeAjuda({
        assunto,
        texto,
        contato: "ajuda@exemplo.com",
        comConta: false,
        contatoOpcional: true,
      }),
    ).toEqual({ ok: true, dados: { assunto, texto, contato: "ajuda@exemplo.com" } })
    expect(
      validarPedidoDeAjuda({
        assunto,
        texto,
        contato: "telefone",
        comConta: false,
        contatoOpcional: true,
      }),
    ).toMatchObject({
      ok: false,
      erros: { contato: "Escreva um e-mail ou um telefone com DDD." },
    })
    expect(
      validarPedidoDeAjuda({
        assunto,
        texto,
        contato: "52998224725",
        comConta: false,
        contatoOpcional: true,
      }),
    ).toMatchObject({
      ok: false,
      erros: { contato: "Escreva o telefone com o DDD entre parênteses." },
    })
    // Negativo: sem a opção explícita, o contato vazio continua obrigatório.
    expect(validarPedidoDeAjuda({ assunto, texto, contato: "", comConta: false })).toMatchObject({
      ok: false,
      erros: { contato: "Deixe um e-mail ou um telefone com DDD para respondermos." },
    })
  })
})

describe("chave de envio e trava de toque duplo", () => {
  it("reaproveita a chave guardada e gera outra quando não há", () => {
    expect(chaveDoEnvio("chave-existente")).toBe("chave-existente")
    const nova = chaveDoEnvio(null)
    expect(nova).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(chaveDoEnvio(null)).not.toBe(nova)
  })

  it("o segundo toque em curso é ignorado e a retentativa reusa a mesma chave", async () => {
    const pedidos: Record<string, unknown>[] = []
    let resolver: (resposta: Response) => void = () => {}
    const buscar = vi.fn((_caminho: string, init: RequestInit) => {
      pedidos.push(JSON.parse(String(init.body)) as Record<string, unknown>)
      return new Promise<Response>((resolve) => {
        resolver = resolve
      })
    })
    vi.stubGlobal("fetch", buscar)
    const guarda = criarGuardaDeEnvio("envio|conta|ajuda")
    const pedido = {
      assunto: "defeito" as const,
      texto: "O botão não abre.",
      chave: "22222222-2222-4222-8222-222222222222",
    }
    const mensagem = (falha: unknown) => mensagemDeFalhaDeAjuda(falha)
    const primeiro = tentarEnviarPedidoDeAjuda({ guarda, pedido, mensagem })
    const segundo = await tentarEnviarPedidoDeAjuda({ guarda, pedido, mensagem })
    expect(segundo).toEqual({ tipo: "ignorado" })
    expect(buscar).toHaveBeenCalledTimes(1)
    resolver(new Response(JSON.stringify({ id: "a1" }), { status: 201 }))
    expect(await primeiro).toEqual({
      tipo: "enviado",
      valor: { tipo: "conta", id: "a1" },
    })

    buscar.mockReset()
    buscar
      .mockRejectedValueOnce(new TypeError("rede"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "a2" }), { status: 201 }))
    const falha = await tentarEnviarPedidoDeAjuda({ guarda, pedido, mensagem })
    expect(falha).toEqual({ tipo: "falha", mensagem: SEM_CONEXAO_AJUDA })
    const retentativa = await tentarEnviarPedidoDeAjuda({ guarda, pedido, mensagem })
    expect(retentativa).toEqual({ tipo: "enviado", valor: { tipo: "conta", id: "a2" } })
    const corpos = buscar.mock.calls.map(
      (chamada) => JSON.parse(String((chamada[1] as RequestInit).body)) as Record<string, unknown>,
    )
    expect(corpos.map((corpo) => corpo["chave"])).toEqual([pedido.chave, pedido.chave])
  })
})

describe("frases de erro da Ajuda", () => {
  it.each([
    [
      new FalhaDaApi("invalido", 400, "cpf-no-texto", null),
      "Não escreva CPF no texto do chamado. Conte o que aconteceu sem o número.",
    ],
    [
      new FalhaDaApi("invalido", 400, "contato-invalido", null),
      "Escreva um e-mail ou um telefone com DDD.",
    ],
    [
      new FalhaDaApi("invalido", 400, "contato-obrigatorio", null),
      "Deixe um e-mail ou um telefone com DDD para respondermos.",
    ],
    [
      new FalhaDaApi("invalido", 400, "contato-nao-permitido", null),
      "Com a sua sessão, a resposta chega nos seus avisos. Não é preciso contato.",
    ],
    [
      new FalhaDaApi("limite", 429, "limite", null),
      "Muitas tentativas seguidas. Espere um pouco e tente de novo.",
    ],
    [
      new FalhaDaApi("sem-sessao", 401, null, null),
      "Sua sessão expirou. Entre de novo para continuar.",
    ],
    [
      new FalhaDaApi("indisponivel", 503, "indisponivel", null),
      "O serviço está indisponível agora. Tente de novo em instantes.",
    ],
    [new FalhaDaApi("rede", 0, null, null), SEM_CONEXAO_AJUDA],
    [
      new FalhaDaApi("recusado", 403, "origem-recusada", null),
      "Não foi possível enviar a sua mensagem. Tente de novo.",
    ],
    [new Error("x"), "Não foi possível enviar a sua mensagem. Tente de novo."],
  ])("cada erro tem frase própria: %o", (falha, esperada) => {
    expect(mensagemDeFalhaDeAjuda(falha)).toBe(esperada)
  })

  it("a frase do servidor vale quando vem", () => {
    expect(
      mensagemDeFalhaDeAjuda(
        new FalhaDaApi("invalido", 400, "cpf-no-texto", "Mensagem do servidor."),
      ),
    ).toBe("Mensagem do servidor.")
  })
})

describe("chave de envio em navegador sem randomUUID", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("continua sendo um UUID aceito pelo contrato", () => {
    const original = globalThis.crypto
    vi.stubGlobal("crypto", { getRandomValues: original.getRandomValues.bind(original) })
    const chave = novaChaveDeAjuda()
    expect(chave).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(novaChaveDeAjuda()).not.toBe(chave)
  })
})
