import { describe, expect, it, vi } from "vitest"
import {
  acoesDoMenuDaPergunta,
  acoesDoMenuDaResposta,
  motivoDaDenuncia,
  nomeDoAutor,
  podeMarcarResolvida,
  podeReabrir,
  podeResolverSemResposta,
  rotuloDaAcao,
} from "@/src/perguntas/acoes"
import { chaveDeEnvio, criarGuardaDeEnvio, textoDepoisDoEnvio } from "@/src/perguntas/envio"
import {
  dadosDaPergunta,
  errosDoFormularioDaPergunta,
  problemaDaResposta,
} from "@/src/perguntas/formulario"
import {
  acompanharApagamentoDoRascunhoPerguntar,
  apagarRascunhoPerguntar,
  guardarRascunhoPerguntar,
  lerRascunhoPerguntar,
} from "@/src/perguntas/rascunho"

function armazenamento(inicial: Record<string, string> = {}): Storage {
  const dados = new Map(Object.entries(inicial))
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

describe("envio com toque duplo", () => {
  it("o segundo toque enquanto o primeiro está em curso é ignorado", async () => {
    const guarda = criarGuardaDeEnvio()
    let resolver: (valor: string) => void = () => {}
    const acao = vi.fn(
      () =>
        new Promise<string>((resolva) => {
          resolver = resolva
        }),
    )
    const primeiro = guarda.executar(acao)
    expect(guarda.ocupado()).toBe(true)
    const segundo = await guarda.executar(acao)
    expect(segundo).toEqual({ tipo: "ignorado" })
    expect(acao).toHaveBeenCalledTimes(1)
    resolver("ok")
    expect(await primeiro).toEqual({ tipo: "enviado", valor: "ok" })
    expect(guarda.ocupado()).toBe(false)
  })

  it("depois de uma falha, a guarda libera o próximo envio", async () => {
    const guarda = criarGuardaDeEnvio()
    const falha = await guarda.executar(() => Promise.reject(new Error("sem rede")))
    expect(falha.tipo).toBe("falha")
    expect(guarda.ocupado()).toBe(false)
    expect(await guarda.executar(() => Promise.resolve("ok"))).toEqual({
      tipo: "enviado",
      valor: "ok",
    })
  })

  it("a trava com chave vive fora do componente: sair e voltar não duplica", async () => {
    const chave = chaveDeEnvio("conta-a", "resposta", "p1")
    const primeiraTela = criarGuardaDeEnvio(chave)
    const telaRemontada = criarGuardaDeEnvio(chave)
    let resolver: (valor: string) => void = () => {}
    const emCurso = primeiraTela.executar(
      () =>
        new Promise<string>((resolva) => {
          resolver = resolva
        }),
    )
    expect(telaRemontada.ocupado()).toBe(true)
    expect(await telaRemontada.executar(() => Promise.resolve("duplicado"))).toEqual({
      tipo: "ignorado",
    })
    resolver("ok")
    expect(await emCurso).toEqual({ tipo: "enviado", valor: "ok" })
    expect(telaRemontada.ocupado()).toBe(false)
    expect(await telaRemontada.executar(() => Promise.resolve("depois"))).toEqual({
      tipo: "enviado",
      valor: "depois",
    })
  })

  it("chaves de outra conta ou pergunta não travam entre si", async () => {
    const a = criarGuardaDeEnvio(chaveDeEnvio("conta-a", "resposta", "p1"))
    const b = criarGuardaDeEnvio(chaveDeEnvio("conta-b", "resposta", "p1"))
    const c = criarGuardaDeEnvio(chaveDeEnvio("conta-a", "resposta", "p2"))
    let resolver: (valor: string) => void = () => {}
    const emCurso = a.executar(
      () =>
        new Promise<string>((resolva) => {
          resolver = resolva
        }),
    )
    expect(b.ocupado()).toBe(false)
    expect(c.ocupado()).toBe(false)
    expect(await b.executar(() => Promise.resolve("b"))).toEqual({ tipo: "enviado", valor: "b" })
    expect(await c.executar(() => Promise.resolve("c"))).toEqual({ tipo: "enviado", valor: "c" })
    resolver("a")
    expect(await emCurso).toEqual({ tipo: "enviado", valor: "a" })
  })
})

describe("o texto do campo depois do envio", () => {
  it("falha e toque ignorado mantêm o texto; envio confirmado limpa", () => {
    expect(textoDepoisDoEnvio("meu texto", { tipo: "falha", falha: new Error("x") })).toBe(
      "meu texto",
    )
    expect(textoDepoisDoEnvio("meu texto", { tipo: "ignorado" })).toBe("meu texto")
    expect(textoDepoisDoEnvio("meu texto", { tipo: "enviado", valor: "id" })).toBe("")
    expect(textoDepoisDoEnvio("texto novo", { tipo: "enviado", valor: "id" }, "meu texto")).toBe(
      "texto novo",
    )
    expect(textoDepoisDoEnvio("meu texto", { tipo: "enviado", valor: "id" }, "meu texto")).toBe("")
  })
})

describe("limites do servidor no formulário", () => {
  it("a pergunta aceita título de 8 a 300 e detalhes até 60", () => {
    const valida = {
      titulo: "Alguém indica eletricista?",
      texto: "Atende no sábado?",
      topico: "servicos_locais",
    }
    expect(errosDoFormularioDaPergunta(valida)).toEqual({})
    expect(errosDoFormularioDaPergunta({ ...valida, titulo: "Curta" }).titulo).toContain("contexto")
    expect(errosDoFormularioDaPergunta({ ...valida, titulo: "x".repeat(301) }).titulo).toContain(
      "300",
    )
    expect(errosDoFormularioDaPergunta({ ...valida, titulo: "x".repeat(300) })).toEqual({})
    expect(errosDoFormularioDaPergunta({ ...valida, texto: "x".repeat(61) }).texto).toContain("60")
    expect(errosDoFormularioDaPergunta({ ...valida, texto: "x".repeat(60) })).toEqual({})
  })

  it("os dados enviados vão aparados e com o tópico escolhido", () => {
    expect(
      dadosDaPergunta({
        titulo: "  Alguém indica eletricista?  ",
        texto: "  Atende no sábado?  ",
        topico: "servicos_locais",
      }),
    ).toEqual({
      titulo: "Alguém indica eletricista?",
      assunto: "Atende no sábado?",
      topico: "servicos_locais",
    })
  })

  it("a resposta aceita de 5 a 2000 caracteres", () => {
    expect(problemaDaResposta("")).toContain("pelo menos 5")
    expect(problemaDaResposta("abcd")).toContain("pelo menos 5")
    expect(problemaDaResposta("abcde")).toBeNull()
    expect(problemaDaResposta("x".repeat(2000))).toBeNull()
    expect(problemaDaResposta("x".repeat(2001))).toContain("2000")
  })
})

describe("quem vê cada ação", () => {
  it("dono vê editar e excluir; outra pessoa só vê denunciar", () => {
    expect(acoesDoMenuDaPergunta({ propria: true })).toEqual(["editar", "excluir"])
    expect(acoesDoMenuDaPergunta({ propria: true })).not.toContain("denunciar")
    expect(acoesDoMenuDaPergunta({ propria: false })).toEqual(["denunciar"])
    expect(acoesDoMenuDaPergunta({ propria: false })).not.toContain("editar")
    expect(acoesDoMenuDaPergunta({ propria: false })).not.toContain("excluir")
  })

  it("na resposta: própria edita e exclui, alheia denuncia, removida não tem ação", () => {
    expect(acoesDoMenuDaResposta({ propria: true, removida: false })).toEqual(["editar", "excluir"])
    expect(acoesDoMenuDaResposta({ propria: false, removida: false })).toEqual(["denunciar"])
    expect(acoesDoMenuDaResposta({ propria: true, removida: true })).toEqual([])
    expect(acoesDoMenuDaResposta({ propria: false, removida: true })).toEqual([])
  })

  it("os rótulos dizem o alvo", () => {
    expect(rotuloDaAcao("editar", "pergunta")).toBe("Editar pergunta")
    expect(rotuloDaAcao("excluir", "resposta")).toBe("Excluir resposta")
    expect(rotuloDaAcao("denunciar", "pergunta")).toBe("Denunciar pergunta")
  })

  it("só a autoria marca resolução e reabre", () => {
    expect(podeReabrir({ propria: true, resolvida: true })).toBe(true)
    expect(podeReabrir({ propria: false, resolvida: true })).toBe(false)
    expect(podeReabrir({ propria: true, resolvida: false })).toBe(false)
    expect(podeResolverSemResposta({ propria: true, resolvida: false })).toBe(true)
    expect(podeResolverSemResposta({ propria: true, resolvida: true })).toBe(false)
    expect(podeMarcarResolvida({ propria: true, resolvida: false }, { removida: false })).toBe(true)
    expect(podeMarcarResolvida({ propria: false, resolvida: false }, { removida: false })).toBe(
      false,
    )
    expect(podeMarcarResolvida({ propria: true, resolvida: false }, { removida: true })).toBe(false)
  })

  it("a denúncia traduz o rótulo para o motivo da API", () => {
    expect(motivoDaDenuncia("Spam")).toBe("spam")
    expect(motivoDaDenuncia("Conteúdo inadequado")).toBe("conteudo-inadequado")
    expect(motivoDaDenuncia("Informação enganosa")).toBe("informacao-enganosa")
    expect(motivoDaDenuncia("Outro")).toBe("outro")
    expect(motivoDaDenuncia("texto desconhecido")).toBe("outro")
  })

  it("o nome de quem escreveu nunca fica vazio", () => {
    expect(nomeDoAutor("Ana", false)).toBe("Ana")
    expect(nomeDoAutor("", false)).toBe("Alguém da cidade")
    expect(nomeDoAutor("Ana", true)).toBe("Você")
  })
})

describe("rascunho do perguntar por conta", () => {
  it("guarda e lê o rascunho da mesma conta", () => {
    const local = armazenamento()
    guardarRascunhoPerguntar(
      "conta-a",
      { titulo: "Eletricista?", texto: "sábado", topico: "servicos_locais" },
      local,
    )
    expect(lerRascunhoPerguntar("conta-a", local)).toEqual({
      titulo: "Eletricista?",
      texto: "sábado",
      topico: "servicos_locais",
    })
  })

  it("o rascunho não passa de uma conta para outra (negativo)", () => {
    const local = armazenamento()
    guardarRascunhoPerguntar(
      "conta-a",
      { titulo: "Segredo da conta A", texto: "", topico: "" },
      local,
    )
    expect(lerRascunhoPerguntar("conta-b", local)).toEqual({ titulo: "", texto: "", topico: "" })
  })

  it("lixo no armazenamento vira rascunho vazio, e aparelho sem armazenamento não quebra", () => {
    const local = armazenamento({ "bivaque:perguntar:conta-a": "{quebrado" })
    expect(lerRascunhoPerguntar("conta-a", local)).toEqual({ titulo: "", texto: "", topico: "" })
    expect(() =>
      guardarRascunhoPerguntar("conta-a", { titulo: "x", texto: "", topico: "" }, null),
    ).not.toThrow()
    expect(lerRascunhoPerguntar("conta-a", null)).toEqual({ titulo: "", texto: "", topico: "" })
  })

  it("apagar remove só o rascunho daquela conta", () => {
    const local = armazenamento()
    guardarRascunhoPerguntar("conta-a", { titulo: "A", texto: "", topico: "" }, local)
    guardarRascunhoPerguntar("conta-b", { titulo: "B", texto: "", topico: "" }, local)
    apagarRascunhoPerguntar("conta-a", local)
    expect(lerRascunhoPerguntar("conta-a", local).titulo).toBe("")
    expect(lerRascunhoPerguntar("conta-b", local).titulo).toBe("B")
  })

  it("rascunho vazio apaga o registro em vez de guardar vazio", () => {
    const local = armazenamento()
    guardarRascunhoPerguntar("conta-a", { titulo: "A", texto: "", topico: "" }, local)
    guardarRascunhoPerguntar("conta-a", { titulo: "", texto: "", topico: "outros" }, local)
    expect(local.length).toBe(0)
  })

  it("duas instâncias: a reaberta limpa o campo quando a confirmação apaga o rascunho", () => {
    const local = armazenamento()
    const enviado = { titulo: "Pergunta antiga", texto: "detalhe", topico: "servicos_locais" }
    guardarRascunhoPerguntar("conta-a", enviado, local)

    // Instância reaberta durante o envio: estado local veio do rascunho.
    let tela = lerRascunhoPerguntar("conta-a", local)
    const ultimo = { ...tela }
    const parar = acompanharApagamentoDoRascunhoPerguntar("conta-a", () => {
      tela = {
        titulo: tela.titulo === ultimo.titulo ? "" : tela.titulo,
        texto: tela.texto === ultimo.texto ? "" : tela.texto,
        topico: tela.topico === ultimo.topico ? "outros" : tela.topico,
      }
    })

    apagarRascunhoPerguntar("conta-a", local, enviado)

    expect(lerRascunhoPerguntar("conta-a", local)).toEqual({
      titulo: "",
      texto: "",
      topico: "",
    })
    expect(tela).toEqual({ titulo: "", texto: "", topico: "outros" })
    parar()
  })

  it("campos vazios removem o rascunho sem avisar; só o apagamento explícito avisa", () => {
    const local = armazenamento()
    let avisos = 0
    const parar = acompanharApagamentoDoRascunhoPerguntar("conta-a", () => {
      avisos += 1
    })
    // Escolher assunto com título e detalhes vazios: o registro automático remove
    // o rascunho direto, sem devolver o assunto para "outros".
    guardarRascunhoPerguntar("conta-a", { titulo: "", texto: "", topico: "servicos_locais" }, local)
    expect(avisos).toBe(0)
    expect(local.length).toBe(0)
    // Apagar o título para reescrever também remove direto, sem avisar.
    guardarRascunhoPerguntar(
      "conta-a",
      { titulo: "Pergunta", texto: "", topico: "servicos_locais" },
      local,
    )
    guardarRascunhoPerguntar("conta-a", { titulo: "", texto: "", topico: "servicos_locais" }, local)
    expect(avisos).toBe(0)
    expect(local.length).toBe(0)
    // O apagamento explícito (publicar ou sair da conta) avisa a instância montada.
    guardarRascunhoPerguntar(
      "conta-a",
      { titulo: "Pergunta", texto: "", topico: "servicos_locais" },
      local,
    )
    apagarRascunhoPerguntar("conta-a", local)
    expect(avisos).toBe(1)
    parar()
  })

  it("duas instâncias: confirmação antiga não apaga texto novo digitado depois", () => {
    const local = armazenamento()
    const enviado = { titulo: "Pergunta antiga", texto: "detalhe", topico: "servicos_locais" }
    guardarRascunhoPerguntar("conta-a", enviado, local)

    let tela = lerRascunhoPerguntar("conta-a", local)
    let ultimo = { ...tela }
    const parar = acompanharApagamentoDoRascunhoPerguntar("conta-a", () => {
      tela = {
        titulo: tela.titulo === ultimo.titulo ? "" : tela.titulo,
        texto: tela.texto === ultimo.texto ? "" : tela.texto,
        topico: tela.topico === ultimo.topico ? "outros" : tela.topico,
      }
    })
    tela = { titulo: "Pergunta nova", texto: "", topico: "outros" }
    ultimo = { ...tela }
    guardarRascunhoPerguntar("conta-a", tela, local)

    apagarRascunhoPerguntar("conta-a", local, enviado)

    expect(lerRascunhoPerguntar("conta-a", local)).toEqual(tela)
    expect(tela).toEqual({ titulo: "Pergunta nova", texto: "", topico: "outros" })
    parar()
  })
})
