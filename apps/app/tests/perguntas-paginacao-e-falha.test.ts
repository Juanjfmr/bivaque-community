import { describe, expect, it } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { ListaDePerguntas, PerguntaDaLista } from "@/lib/dados/perguntas"
import { estadoDaFalha, mensagemDaFalha } from "@/src/perguntas/estado"
import { juntarPerguntas } from "@/src/perguntas/lista"
import { avisoDaSalva, comIdSalvo, comPerguntaSalva } from "@/src/perguntas/salvar"

function pergunta(id: string, partes: Partial<PerguntaDaLista> = {}): PerguntaDaLista {
  return {
    id,
    titulo: `Pergunta ${id}`,
    assunto: "Serviços",
    criadaEm: "2026-12-20T12:00:00.000Z",
    autor: "Ana",
    autorId: "u-ana",
    propria: false,
    resolvida: false,
    respostas: 0,
    seguem: 0,
    grupo: null,
    destaque: null,
    ...partes,
  }
}

function pagina(partes: Partial<ListaDePerguntas> = {}): ListaDePerguntas {
  return {
    perguntas: [],
    proximo: null,
    cidade: "Manaus",
    resolvidas: 2,
    ...partes,
  }
}

describe("paginação da lista de perguntas", () => {
  it("sem página nenhuma não há lista", () => {
    expect(juntarPerguntas([])).toBeNull()
  })

  it("junta as páginas na ordem do servidor e não repete id", () => {
    const juntada = juntarPerguntas([
      pagina({ perguntas: [pergunta("a"), pergunta("b")], proximo: "20" }),
      pagina({ perguntas: [pergunta("b"), pergunta("c")], proximo: null }),
    ])
    expect(juntada?.perguntas.map((item) => item.id)).toEqual(["a", "b", "c"])
    expect(juntada?.proximo).toBeNull()
    expect(juntada?.cidade).toBe("Manaus")
    expect(juntada?.resolvidas).toBe(2)
  })

  it("página cheia mantém o cursor para o Ver mais; a última zera", () => {
    const primeira = juntarPerguntas([pagina({ perguntas: [pergunta("a")], proximo: "20" })])
    expect(primeira?.proximo).toBe("20")
    const ultima = juntarPerguntas([
      pagina({ perguntas: [pergunta("a")], proximo: "20" }),
      pagina({ perguntas: [pergunta("b")], proximo: null }),
    ])
    expect(ultima?.proximo).toBeNull()
  })

  it("página de outra cidade não é somada e o cursor volta para o da primeira", () => {
    const juntada = juntarPerguntas([
      pagina({ perguntas: [pergunta("a")], proximo: "20" }),
      pagina({ perguntas: [pergunta("b")], cidade: "Recife", proximo: null }),
      pagina({ perguntas: [pergunta("c")], proximo: null }),
    ])
    expect(juntada?.perguntas.map((item) => item.id)).toEqual(["a"])
    expect(juntada?.proximo).toBe("20")
  })
})

describe("falhas da jornada de perguntas", () => {
  it("403 e sessão vencida viram sem permissão", () => {
    expect(estadoDaFalha(new FalhaDaApi("recusado", 403))).toBe("sem-permissao")
    expect(estadoDaFalha(new FalhaDaApi("sem-sessao", 401))).toBe("sem-permissao")
  })

  it("404 vira indisponível e 400/500 viram erro comum", () => {
    expect(estadoDaFalha(new FalhaDaApi("nao-encontrado", 404))).toBe("indisponivel")
    expect(estadoDaFalha(new FalhaDaApi("invalido", 400))).toBe("erro")
    expect(estadoDaFalha(new FalhaDaApi("indisponivel", 503))).toBe("erro")
    expect(estadoDaFalha(new Error("boom"))).toBe("erro")
  })

  it("sem conexão tem estado e frase próprios", () => {
    const rede = new FalhaDaApi("rede", 0)
    expect(estadoDaFalha(rede)).toBe("sem-conexao")
    expect(mensagemDaFalha(rede, "lista")).toBe("Sem conexão. Confira a internet e tente de novo.")
  })

  it("a frase do servidor vence; sem ela, a frase da ação", () => {
    expect(
      mensagemDaFalha(
        new FalhaDaApi("recusado", 403, "recusado", "Sua conta não pode perguntar nesta cidade."),
        "publicar",
      ),
    ).toBe("Sua conta não pode perguntar nesta cidade.")
    expect(mensagemDaFalha(new FalhaDaApi("recusado", 403), "resposta")).toBe(
      "Não foi possível enviar sua resposta. Seu texto foi mantido.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("nao-encontrado", 404), "pergunta")).toBe(
      "Esta pergunta não está mais disponível.",
    )
  })
})

describe("salvar pergunta", () => {
  it("adiciona e remove sem repetir", () => {
    expect(comIdSalvo([], "q1", true)).toEqual(["q1"])
    expect(comIdSalvo(["q1"], "q1", true)).toEqual(["q1"])
    expect(comIdSalvo(["q1", "q2"], "q1", false)).toEqual(["q2"])
  })

  it("atualiza a conversa aberta só quando é a mesma pergunta", () => {
    const conversa = {
      pergunta: {
        id: "q1",
        titulo: "Pergunta",
        corpo: "",
        assunto: "",
        criadaEm: "2026-12-20T12:00:00.000Z",
        editada: false,
        resolvida: false,
        resolvidaPorResposta: null,
        propria: false,
        autor: "",
        autorId: "",
        cidade: "Manaus",
        grupo: null,
        salva: false,
        seguem: 0,
      },
      respostas: [],
    }
    expect(comPerguntaSalva(conversa, "q1", true).pergunta.salva).toBe(true)
    expect(comPerguntaSalva(conversa, "q2", true).pergunta.salva).toBe(false)
  })

  it("o aviso diz o que aconteceu", () => {
    expect(avisoDaSalva(true)).toContain("salva")
    expect(avisoDaSalva(false)).toContain("removida")
  })
})
