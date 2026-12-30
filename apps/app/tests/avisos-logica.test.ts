import type { InfiniteData } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  type AvisoRecebido,
  type ListaDeAvisos,
  lerAvisos,
  marcarGrupoLido,
  marcarLido,
  marcarTodosLidos,
} from "@/lib/dados/avisos"
import { juntarAvisos } from "@/src/avisos/consulta"
import { caminhoDoAviso } from "@/src/avisos/destino"
import { mensagemDoAviso, quandoDoAviso } from "@/src/avisos/estado"
import { comAvisosLidos, diaDoAviso, gruposDosAvisos } from "@/src/avisos/lista"
import { mensagemDaFalha } from "@/src/conversas/estado"

function aviso(partes: Partial<AvisoRecebido> = {}): AvisoRecebido {
  return {
    id: "a1",
    texto: "comentou na sua publicação",
    destino: "/app/conversa/c1000000-0000-4000-8000-000000000001",
    assunto: null,
    lida: false,
    criadaEm: "2026-12-23T12:00:00.000Z",
    tipo: "comment",
    grupo: "comment|created|post|90000000-0000-4000-8000-000000000001",
    total: 1,
    ...partes,
  }
}

function responder(corpo: unknown, status = 200) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(corpo), { status }))
  vi.stubGlobal("fetch", fetch)
  return fetch
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("avisos: destino só quando a tela existe no app", () => {
  it("conversa, pergunta, anúncio, entrar, comunidade, negócios e você viram caminho", () => {
    expect(caminhoDoAviso("/app/conversa/c1000000-0000-4000-8000-000000000001")).toEqual({
      nome: "conversa",
      caminho: "/conversa/c1000000-0000-4000-8000-000000000001",
    })
    expect(caminhoDoAviso("/app/pergunta/p1")).toEqual({
      nome: "pergunta",
      caminho: "/pergunta/p1",
    })
    expect(caminhoDoAviso("/app/anuncio/a1")).toEqual({ nome: "anuncio", caminho: "/anuncio/a1" })
    expect(caminhoDoAviso("/app/entrar/analise")).toEqual({
      nome: "entrar",
      caminho: "/entrar/analise",
    })
    expect(caminhoDoAviso("/app/comunidade")).toEqual({
      nome: "comunidade",
      caminho: "/comunidade",
    })
    expect(caminhoDoAviso("/app/negocios")).toEqual({ nome: "negocios", caminho: "/negocios" })
    expect(caminhoDoAviso("/app/guia/a1")).toEqual({ nome: "verbete", caminho: "/guia/a1" })
    expect(caminhoDoAviso("/app/voce")).toEqual({ nome: "voce", caminho: "/voce" })
  })

  it("evento, grupo, publicação, pedido, chamados, guia sem id e lixo ficam sem link", () => {
    for (const destino of [
      "/app/evento/e1",
      "/app/grupo/g1",
      "/app/publicacao/p1",
      "/app/pedido/r1",
      "/app/chamados",
      "/app/guia",
      "http://exemplo.invalid/app/conversa/c1",
      "/app/conversa/",
      "/",
    ]) {
      expect(caminhoDoAviso(destino), destino).toBeNull()
    }
  })
})

describe("avisos: lista e marcação", () => {
  it("junta páginas sem repetir grupo e mantém a contagem global da primeira", () => {
    const pagina1: ListaDeAvisos = {
      avisos: [aviso({ id: "a1", grupo: "g1" }), aviso({ id: "a2", grupo: "g2" })],
      proximo: "20",
      naoLidos: 5,
    }
    const pagina2: ListaDeAvisos = {
      avisos: [aviso({ id: "a2", grupo: "g2" }), aviso({ id: "a3", grupo: "g3" })],
      proximo: null,
      naoLidos: 4,
    }
    expect(juntarAvisos([pagina1, pagina2])).toEqual({
      avisos: [
        aviso({ id: "a1", grupo: "g1" }),
        aviso({ id: "a2", grupo: "g2" }),
        aviso({ id: "a3", grupo: "g3" }),
      ],
      proximo: null,
      naoLidos: 5,
    })
  })

  it("marcar um grupo deixa só as linhas do grupo lidas e desconta o que o servidor devolveu", () => {
    const dados: InfiniteData<ListaDeAvisos> = {
      pages: [
        {
          avisos: [aviso({ id: "a1", grupo: "g1" }), aviso({ id: "a2", grupo: "g2" })],
          proximo: null,
          naoLidos: 5,
        },
      ],
      pageParams: [null],
    }
    const depois = comAvisosLidos(dados, { tipo: "grupo", grupo: "g1" }, 2)
    expect(depois.pages[0]?.naoLidos).toBe(3)
    expect(depois.pages[0]?.avisos.map((item) => item.lida)).toEqual([true, false])
    // A contagem nunca fica negativa mesmo se o servidor devolver mais que o total local.
    const todos = comAvisosLidos(dados, { tipo: "todas" }, 99)
    expect(todos.pages[0]?.naoLidos).toBe(0)
    expect(todos.pages[0]?.avisos.every((item) => item.lida)).toBe(true)
  })
})

describe("avisos: porta e mensagens", () => {
  it.each([
    [401, "Sua sessão expirou. Entre de novo para continuar."],
    [403, "Sua conta não pode fazer isso agora."],
    [404, "Não encontramos o que você procurava."],
    [429, "Muitas tentativas seguidas. Espere um pouco."],
    [503, "O serviço está indisponível agora. Tente de novo em instantes."],
  ])("leitura com %i sobe com o código mapeado", async (status, texto) => {
    responder({ erro: "x" }, status)
    const falha = await lerAvisos().catch((erro: unknown) => erro)
    expect(falha).toBeInstanceOf(FalhaDaApi)
    expect(mensagemDaFalha(falha, "avisos")).toBe(texto)
  })

  it("marca grupo e todos pelo cliente único e devolve o número gravado", async () => {
    const grupo = responder({ atualizados: 3 })
    expect(await marcarGrupoLido("comment|created|post|90000000-0000-4000-8000-000000000001")).toBe(
      3,
    )
    expect(grupo).toHaveBeenCalledWith(
      "/api/app/avisos/lidos",
      expect.objectContaining({ method: "POST", body: expect.stringContaining("grupo") }),
    )
    const todos = responder({ atualizados: 4 })
    expect(await marcarTodosLidos()).toBe(4)
    expect(todos).toHaveBeenCalledWith(
      "/api/app/avisos/lidos",
      expect.objectContaining({ body: '{"todos":true}' }),
    )
    responder({ atualizados: 1 })
    expect(await marcarLido("a1")).toBe(1)
  })

  it("frase de falha ao marcar usa o padrão quando o servidor não fala", () => {
    expect(mensagemDoAviso(new Error("x"), "marcar")).toBe(
      "Não foi possível marcar como lido. Tente de novo.",
    )
    expect(mensagemDoAviso(new FalhaDaApi("rede", 0), "marcar-todas")).toBe(
      "Sem conexão. Confira a internet e tente de novo.",
    )
    expect(mensagemDoAviso(new FalhaDaApi("indisponivel", 503), "marcar-todas")).toBe(
      "Não foi possível marcar todos como lidos. Tente de novo.",
    )
  })

  it("data inválida do aviso não inventa hora", () => {
    expect(quandoDoAviso("data torta")).toBe("")
    expect(quandoDoAviso("2026-12-23T12:00:00.000Z")).not.toBe("")
  })
})

describe("avisos por dia", () => {
  const agora = new Date(2026, 11, 26, 9, 0)
  const em = (dia: number, hora: number) => new Date(2026, 11, dia, hora).toISOString()

  it("o dia é o do relógio de quem lê, não 24 horas corridas", () => {
    expect(diaDoAviso(em(26, 0), agora)).toBe("Hoje")
    expect(diaDoAviso(em(25, 23), agora)).toBe("Ontem")
    expect(diaDoAviso(em(24, 23), agora)).toBe("Antes")
    expect(diaDoAviso("data torta", agora)).toBe("Antes")
  })

  it("agrupa só os não lidos e não mostra dia vazio", () => {
    const grupos = gruposDosAvisos(
      [
        aviso({ id: "a1", criadaEm: em(26, 8) }),
        aviso({ id: "a2", criadaEm: em(26, 7), lida: true }),
        aviso({ id: "a3", criadaEm: em(20, 7) }),
      ],
      agora,
    )
    expect(grupos.map(({ dia, avisos }) => [dia, avisos.map((item) => item.id)])).toEqual([
      ["Hoje", ["a1"]],
      ["Antes", ["a3"]],
    ])
  })
})
