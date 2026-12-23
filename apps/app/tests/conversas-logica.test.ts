import { QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { DetalheDaConversa, Mensagem } from "@/lib/dados/conversas"
import { concluirBloqueio } from "@/src/conversas/bloqueio"
import { chaveDaConversa, chaveDosBloqueios } from "@/src/conversas/consulta"
import { contexto } from "@/src/conversas/contexto"
import {
  ehAFolhaAberta,
  falhaDaDenuncia,
  motivoDaDenuncia,
  NOTA_MAXIMA,
  ROTULO_DENUNCIAR_ULTIMA_MENSAGEM,
  TEXTO_DA_DENUNCIA_ENVIADA,
} from "@/src/conversas/denuncia"
import {
  acompanharEstadoDoEnvio,
  chaveDaMensagem,
  comMensagem,
  confirmarMensagemNaConversa,
  ENVIO_OCIOSO,
  esquecerChaveDaMensagem,
  guardarEstadoDoEnvio,
  historicoInicial,
  juntarMensagens,
  lerEstadoDoEnvio,
  MAXIMO_DA_MENSAGEM,
  problemaDaMensagem,
  receberAnteriores,
  receberJanela,
} from "@/src/conversas/envio"
import {
  acaoDePermissao,
  deveMarcarComoLida,
  envioRecusado,
  escondeDadosPorPermissao,
  estadoDaFalha,
  faltaConfirmarConta,
  intervaloDeAtualizacao,
  mensagemDaFalha,
  paraDeConsultar,
  reconsultaEmFoco,
  telaDaLeitura,
} from "@/src/conversas/estado"
import { caminhoDoItem, lerItemDaConversa, temItem } from "@/src/conversas/item"
import {
  abrirConversa,
  CAMINHO_DAS_CONVERSAS,
  caminhoDaConversa,
  caminhoDosDesapegos,
  voltarParaConversas,
} from "@/src/conversas/navegacao"
import {
  acompanharRascunhoDeMensagem,
  apagarRascunhoDeMensagem,
  chaveDoRascunhoDeMensagem,
  guardarRascunhoDeMensagem,
  lerRascunhoDeMensagem,
} from "@/src/conversas/rascunho"
import { deveAcompanhar, pertoDoFim } from "@/src/conversas/rolagem"
import { fixarEscopoDaConta } from "@/src/sessao/cache"

function mensagem(id: string, partes: Partial<Mensagem> = {}): Mensagem {
  return {
    id,
    conteudo: `texto ${id}`,
    minha: false,
    criadaEm: "2026-12-23T12:00:00.000Z",
    ...partes,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("conversas: estado das falhas", () => {
  it("traduz 401, 403, 404, 429, 503 e rede sem repetir a mesma frase", () => {
    expect(mensagemDaFalha(new FalhaDaApi("sem-sessao", 401), "caixa")).toBe(
      "Sua sessão expirou. Entre de novo para continuar.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("recusado", 403), "enviar")).toBe(
      "Não é possível enviar a esta pessoa.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("nao-encontrado", 404), "conversa")).toBe(
      "Esta conversa não está mais disponível.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("limite", 429), "enviar")).toBe(
      "Muitas tentativas seguidas. Espere um pouco.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("indisponivel", 503), "caixa")).toBe(
      "O serviço está indisponível agora. Tente de novo em instantes.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("indisponivel", 503), "enviar")).toBe(
      "Não foi possível enviar agora. Seu texto foi mantido.",
    )
    expect(mensagemDaFalha(new FalhaDaApi("rede", 0), "caixa")).toBe(
      "Sem conexão. Confira a internet e tente de novo.",
    )
    expect(
      mensagemDaFalha(
        new FalhaDaApi("recusado", 403, "dados-invalidos", "Frase do servidor."),
        "bloquear",
      ),
    ).toBe("Frase do servidor.")
  })

  it("classifica a falha de leitura em cada estado visual", () => {
    expect(estadoDaFalha(new FalhaDaApi("nao-encontrado", 404))).toBe("indisponivel")
    expect(estadoDaFalha(new FalhaDaApi("sem-sessao", 401))).toBe("sem-permissao")
    expect(estadoDaFalha(new FalhaDaApi("recusado", 403))).toBe("sem-permissao")
    expect(estadoDaFalha(new FalhaDaApi("rede", 0))).toBe("sem-conexao")
    expect(estadoDaFalha(new FalhaDaApi("limite", 429))).toBe("limite")
    expect(estadoDaFalha(new FalhaDaApi("indisponivel", 503))).toBe("erro")
    expect(estadoDaFalha(new Error("x"))).toBe("erro")

    expect(
      escondeDadosPorPermissao({ isError: true, error: new FalhaDaApi("recusado", 403) }),
    ).toBe(true)
    expect(
      escondeDadosPorPermissao({ isError: true, error: new FalhaDaApi("indisponivel", 503) }),
    ).toBe(false)
  })

  it("a tela da leitura segue 404, 403/401, rede, limite, erro e dados", () => {
    const base = { isError: false, error: null, data: undefined, fetchStatus: "fetching" }
    expect(telaDaLeitura(base)).toBe("carregando")
    expect(telaDaLeitura({ ...base, fetchStatus: "paused" })).toBe("sem-conexao")
    expect(
      telaDaLeitura({ ...base, isError: true, error: new FalhaDaApi("nao-encontrado", 404) }),
    ).toBe("indisponivel")
    expect(
      telaDaLeitura({ ...base, isError: true, error: new FalhaDaApi("sem-sessao", 401) }),
    ).toBe("sem-permissao")
    expect(telaDaLeitura({ ...base, isError: true, error: new FalhaDaApi("limite", 429) })).toBe(
      "limite",
    )
    expect(telaDaLeitura({ ...base, isError: true, error: new FalhaDaApi("rede", 0) })).toBe(
      "sem-conexao",
    )
    expect(
      telaDaLeitura({ ...base, isError: true, error: new FalhaDaApi("indisponivel", 503) }),
    ).toBe("erro")
    // Releitura com dado mantém a tela; permissão derruba.
    expect(
      telaDaLeitura({
        ...base,
        data: "x",
        isError: true,
        error: new FalhaDaApi("indisponivel", 503),
      }),
    ).toBe("dados")
    expect(
      telaDaLeitura({
        ...base,
        data: "x",
        isError: true,
        error: new FalhaDaApi("recusado", 403),
      }),
    ).toBe("sem-permissao")
  })

  it("401 volta à entrada e 403 leva a outra tela, nunca de volta à mesma", () => {
    expect(acaoDePermissao(new FalhaDaApi("sem-sessao", 401))).toBe("entrar")
    expect(acaoDePermissao(new FalhaDaApi("recusado", 403))).toBe("desapegos")
  })

  it("a consulta periódica só roda com a tela visível", () => {
    expect(intervaloDeAtualizacao(true)).toBe(15_000)
    expect(intervaloDeAtualizacao(false)).toBe(false)
    expect(intervaloDeAtualizacao(true, 30_000)).toBe(30_000)
  })

  it("só 403 (recusado) vira estado de envio indisponível", () => {
    expect(envioRecusado(new FalhaDaApi("recusado", 403))).toBe(true)
    expect(envioRecusado(new FalhaDaApi("indisponivel", 503))).toBe(false)
    expect(envioRecusado(new Error("x"))).toBe(false)
  })
})

describe("conversas: envio com chave que não duplica", () => {
  it("valida vazio, espaços e o teto de 2000 caracteres", () => {
    expect(problemaDaMensagem("")).toBe("Escreva uma mensagem.")
    expect(problemaDaMensagem("   ")).toBe("Escreva uma mensagem.")
    expect(problemaDaMensagem("Oi")).toBeNull()
    expect(problemaDaMensagem("a".repeat(MAXIMO_DA_MENSAGEM))).toBeNull()
    expect(problemaDaMensagem("a".repeat(MAXIMO_DA_MENSAGEM + 1))).toBe(
      "A mensagem pode ter até 2000 caracteres.",
    )
  })

  it("reusa a chave no mesmo texto, troca ao editar e esquece depois de enviado", () => {
    const escopo = "b".repeat(32)
    const conversa = "c-1"
    const primeira = chaveDaMensagem(escopo, conversa, "Oi")
    expect(chaveDaMensagem(escopo, conversa, "Oi")).toBe(primeira)
    const editada = chaveDaMensagem(escopo, conversa, "Oi, tudo bem?")
    expect(editada).not.toBe(primeira)
    expect(chaveDaMensagem(escopo, conversa, "Oi, tudo bem?")).toBe(editada)
    expect(chaveDaMensagem(escopo, "c-2", "Oi, tudo bem?")).not.toBe(editada)
    expect(chaveDaMensagem("d".repeat(32), conversa, "Oi, tudo bem?")).not.toBe(editada)
    esquecerChaveDaMensagem(escopo, conversa)
    expect(chaveDaMensagem(escopo, conversa, "Oi, tudo bem?")).not.toBe(editada)
  })

  it("confirmação não duplica mensagem já trazida pela consulta", () => {
    const lista = [mensagem("m1")]
    expect(comMensagem(lista, mensagem("m2"))).toHaveLength(2)
    expect(comMensagem(lista, mensagem("m1"))).toBe(lista)
  })

  it("junta páginas de mensagens sem repetir id e preserva a ordem", () => {
    expect(juntarMensagens([mensagem("m2")], [mensagem("m1"), mensagem("m2")])).toEqual([
      mensagem("m2"),
      mensagem("m1"),
    ])
    expect(juntarMensagens([mensagem("m1")], [mensagem("m1")])).toHaveLength(1)
  })
})

describe("conversas: rascunho por conta", () => {
  it("fica no cache por conta e conversa e só apaga o rascunho ainda igual ao enviado", () => {
    const cliente = new QueryClient()
    const escopoA = "a".repeat(32)
    const escopoB = "b".repeat(32)
    expect(lerRascunhoDeMensagem(cliente, escopoA, "c1")).toBe("")
    guardarRascunhoDeMensagem(cliente, escopoA, "c1", "Primeira")
    expect(lerRascunhoDeMensagem(cliente, escopoA, "c1")).toBe("Primeira")
    // Outra conta no mesmo aparelho tem outro escopo e não lê o rascunho.
    expect(lerRascunhoDeMensagem(cliente, escopoB, "c1")).toBe("")
    expect(
      cliente.getQueryCache().find({ queryKey: chaveDoRascunhoDeMensagem(escopoA, "c1") })?.gcTime,
    ).toBe(Infinity)

    let apagados = 0
    const parar = acompanharRascunhoDeMensagem(cliente, escopoA, "c1", () => {
      apagados += 1
    })
    apagarRascunhoDeMensagem(cliente, escopoA, "c1", "Primeira")
    expect(lerRascunhoDeMensagem(cliente, escopoA, "c1")).toBe("")
    expect(apagados).toBe(1)

    guardarRascunhoDeMensagem(cliente, escopoA, "c1", "Segunda")
    // A confirmação de um envio antigo não apaga texto novo digitado depois.
    apagarRascunhoDeMensagem(cliente, escopoA, "c1", "Primeira")
    expect(lerRascunhoDeMensagem(cliente, escopoA, "c1")).toBe("Segunda")
    apagarRascunhoDeMensagem(cliente, escopoA, "c1", "Segunda")
    expect(lerRascunhoDeMensagem(cliente, escopoA, "c1")).toBe("")
    expect(apagados).toBe(2)
    parar()

    guardarRascunhoDeMensagem(cliente, escopoA, "c1", "Terceira")
    guardarRascunhoDeMensagem(cliente, escopoA, "c1", "")
    expect(lerRascunhoDeMensagem(cliente, escopoA, "c1")).toBe("")
  })

  it("troca de conta limpa o rascunho da conta anterior", () => {
    const cliente = new QueryClient()
    const escopoA = "a".repeat(32)
    const escopoB = "b".repeat(32)
    fixarEscopoDaConta(escopoA)
    guardarRascunhoDeMensagem(cliente, escopoA, "c1", "segredo da conta A")
    expect(lerRascunhoDeMensagem(cliente, escopoA, "c1")).toBe("segredo da conta A")
    fixarEscopoDaConta(escopoB, cliente, true)
    expect(lerRascunhoDeMensagem(cliente, escopoB, "c1")).toBe("")
    expect(lerRascunhoDeMensagem(cliente, escopoA, "c1")).toBe("")
  })
})

describe("conversas: rolagem", () => {
  it("só acompanha a última mensagem quem está no fim ou mandou a mensagem", () => {
    expect(pertoDoFim({ scrollTop: 900, clientHeight: 400, scrollHeight: 1300 })).toBe(true)
    expect(pertoDoFim({ scrollTop: 100, clientHeight: 400, scrollHeight: 1300 })).toBe(false)
    expect(deveAcompanhar(true, false)).toBe(true)
    expect(deveAcompanhar(false, true)).toBe(true)
    expect(deveAcompanhar(false, false)).toBe(false)
  })
})

describe("conversas: navegação", () => {
  it("monta os caminhos do catálogo", () => {
    expect(CAMINHO_DAS_CONVERSAS).toBe("/conversas")
    expect(caminhoDaConversa("c-1")).toBe("/conversa/c-1")
    expect(caminhoDaConversa("a/b")).toBe("/conversa/a%2Fb")
    expect(caminhoDosDesapegos()).toBe("/comunidade?aba=desapegos")
    expect(caminhoDoItem("listing", "a1")).toBe("/anuncio/a1")
    expect(caminhoDoItem("provider", "p1")).toBe("/negocio/p1")
    expect(caminhoDoItem("recommendation_thread", "q1")).toBe("/pergunta/q1")
    expect(caminhoDoItem("shared_group", "g1")).toBeNull()
    expect(caminhoDoItem("event_question", "e1")).toBeNull()
    expect(caminhoDoItem("listing", "")).toBeNull()
  })

  it("abrir outra conversa da lateral usa replace; abrir da lista empilha", async () => {
    const navegar = vi.fn()
    await abrirConversa({ navegar, id: "c-1" })
    expect(navegar).toHaveBeenLastCalledWith({ href: "/conversa/c-1" })
    await abrirConversa({ navegar, id: "c-2", substituir: true })
    expect(navegar).toHaveBeenLastCalledWith({ href: "/conversa/c-2", replace: true })
  })

  it("Voltar usa o histórico e, sem histórico, vai à caixa com replace", async () => {
    const back = vi.fn()
    const navigate = vi.fn()
    const router = { history: { back, canGoBack: () => true }, navigate }
    expect(await voltarParaConversas(router)).toBe("historico")
    expect(back).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalled()

    const semHistorico = { history: { back, canGoBack: () => false }, navigate }
    expect(await voltarParaConversas(semHistorico)).toBe("direto")
    expect(navigate).toHaveBeenCalledWith({ href: "/conversas", replace: true })
  })
})

describe("conversas: assunto, contexto e denúncia", () => {
  it("lê o encontro da pergunta pelo item e cai no rótulo quando o tipo não tem leitura", async () => {
    expect(temItem("listing", "a1")).toBe(true)
    expect(temItem("recommendation_thread", "q1")).toBe(true)
    expect(temItem("event_question", "e1")).toBe(true)
    expect(temItem("listing", "")).toBe(false)
    expect(temItem("accepted_family", "x")).toBe(false)
    expect(await lerItemDaConversa("accepted_family", "x")).toBeNull()
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              evento: {
                id: "e1",
                titulo: "Feira do bairro",
                comecaEm: "2026-12-30T12:00:00.000Z",
              },
              visitante: true,
            }),
            { status: 200 },
          ),
      ),
    )
    expect(await lerItemDaConversa("event_question", "e1")).toEqual({
      titulo: "Feira do bairro",
      foto: null,
      preco: null,
    })
    // A pergunta da comunidade também vira assunto lido; o link só existe quando a leitura funciona.
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              pergunta: {
                id: "q1",
                titulo: "Onde doar roupas de inverno?",
                criadaEm: "2026-12-23T12:00:00.000Z",
              },
              respostas: [],
            }),
            { status: 200 },
          ),
      ),
    )
    expect(await lerItemDaConversa("recommendation_thread", "q1")).toEqual({
      titulo: "Onde doar roupas de inverno?",
      foto: null,
      preco: null,
    })
    expect(contexto("listing")?.titulo).toBe("Anúncio")
    expect(contexto("recommendation_thread")?.titulo).toBe("Pergunta da comunidade")
    expect(contexto("event_question")?.titulo).toBe("Pergunta sobre evento")
    expect(contexto("desconhecido")).toBeNull()
  })

  it("a denúncia de mensagem manda o motivo da lista fechada e trata 409 e 404", () => {
    expect(motivoDaDenuncia("Spam")).toBe("spam")
    expect(motivoDaDenuncia("Conteúdo inadequado")).toBe("conteudo-inadequado")
    expect(motivoDaDenuncia("Informação enganosa")).toBe("informacao-enganosa")
    expect(motivoDaDenuncia("Outro")).toBe("outro")
    expect(motivoDaDenuncia("inventado")).toBe("outro")
    expect(NOTA_MAXIMA).toBe(300)
    expect(falhaDaDenuncia(new FalhaDaApi("conflito", 409, "ja-denunciado")).tipo).toBe("repetida")
    expect(falhaDaDenuncia(new FalhaDaApi("nao-encontrado", 404, "alvo-invalido")).texto).toBe(
      "Esta mensagem não está mais disponível.",
    )
    expect(falhaDaDenuncia(new FalhaDaApi("recusado", 403)).tipo).toBe("outra")
    expect(falhaDaDenuncia(new FalhaDaApi("rede", 0)).texto).toBe(
      "Sem conexão. Confira a internet e tente de novo.",
    )
    expect(falhaDaDenuncia(new Error("x")).texto).toBe(
      "Não foi possível enviar a denúncia. Tente de novo.",
    )
  })
})

describe("conversas: correções do lote 6B", () => {
  it("resultado da denúncia só vale para a folha e a mensagem ainda abertas", () => {
    const folhaA = { mensagemId: "m1", abertura: 1 }
    const folhaB = { mensagemId: "m2", abertura: 2 }
    expect(ehAFolhaAberta(folhaA, folhaA)).toBe(true)
    // Fechou a folha: o resultado vira aviso.
    expect(ehAFolhaAberta(null, folhaA)).toBe(false)
    // Trocou de mensagem: o resultado de A não aparece em B.
    expect(ehAFolhaAberta(folhaB, folhaA)).toBe(false)
    // Mesma mensagem reaberta é outra folha.
    expect(ehAFolhaAberta({ mensagemId: "m1", abertura: 3 }, folhaA)).toBe(false)
    expect(TEXTO_DA_DENUNCIA_ENVIADA).toContain("Denúncia enviada")
    expect(ROTULO_DENUNCIAR_ULTIMA_MENSAGEM).toBe("Denunciar última mensagem")
  })

  it("acumula as janelas recebidas sem repetir e sem perder mensagem quando a janela desliza", () => {
    const inicial = historicoInicial({
      mensagens: [mensagem("m1"), mensagem("m2"), mensagem("m3")],
      anterior: "antes-m1",
    })
    // A janela do servidor desliza: m1 sai da janela atual, m4 entra.
    const depoisDaJanela = receberJanela(inicial, {
      mensagens: [mensagem("m2"), mensagem("m3"), mensagem("m4")],
      anterior: "antes-m2",
    })
    expect(depoisDaJanela.mensagens.map((item) => item.id)).toEqual(["m1", "m2", "m3", "m4"])
    expect(depoisDaJanela.anterior).toBe("antes-m1")
    // Sem novidade, o mesmo histórico (nada se repete).
    expect(
      receberJanela(depoisDaJanela, {
        mensagens: [mensagem("m3"), mensagem("m4")],
        anterior: "antes-m3",
      }),
    ).toBe(depoisDaJanela)
    // Nada em comum: faltam mensagens no meio, então o cursor da janela as busca.
    const comLacuna = receberJanela(depoisDaJanela, {
      mensagens: [mensagem("m8"), mensagem("m9")],
      anterior: "antes-m8",
    })
    expect(comLacuna.mensagens.map((item) => item.id)).toEqual(["m8", "m9"])
    expect(comLacuna.anterior).toBe("antes-m8")
    // Página anterior entra acima, sem repetir e mantendo o cursor novo.
    const comAnteriores = receberAnteriores(depoisDaJanela, {
      mensagens: [mensagem("m0"), mensagem("m1")],
      anterior: null,
    })
    expect(comAnteriores.mensagens.map((item) => item.id)).toEqual(["m0", "m1", "m2", "m3", "m4"])
    expect(comAnteriores.anterior).toBeNull()
  })

  it("a chave só é reaproveitada no reenvio da mesma tentativa; texto que já apareceu no servidor é novo", () => {
    const escopo = "e".repeat(32)
    const conversa = "c-5"
    const minhas = [mensagem("m1", { minha: true, conteudo: "Oi" })]
    const primeira = chaveDaMensagem(escopo, conversa, "Oi", minhas)
    // Mesma tentativa, nada novo no servidor: mesma chave.
    expect(chaveDaMensagem(escopo, conversa, "Oi", minhas)).toBe(primeira)
    // A mensagem que parecia ter falhado chegou pelo servidor: texto igual é mensagem nova.
    const chegou = [...minhas, mensagem("m2", { minha: true, conteudo: "Oi" })]
    const nova = chaveDaMensagem(escopo, conversa, "Oi", chegou)
    expect(nova).not.toBe(primeira)
    // Reenviar a nova tentativa ainda reaproveita a chave dela.
    expect(chaveDaMensagem(escopo, conversa, "Oi", chegou)).toBe(nova)
  })

  it("editar o texto esquece a chave mesmo voltando ao texto igual", () => {
    const escopo = "f".repeat(32)
    const conversa = "c-6"
    const primeira = chaveDaMensagem(escopo, conversa, "Oi")
    // O campo chama esquecerChaveDaMensagem a cada edição.
    esquecerChaveDaMensagem(escopo, conversa)
    const outra = chaveDaMensagem(escopo, conversa, "Oi, tudo bem?")
    esquecerChaveDaMensagem(escopo, conversa)
    expect(chaveDaMensagem(escopo, conversa, "Oi")).not.toBe(primeira)
    expect(outra).not.toBe(primeira)
  })

  it("403 nivel-dois-necessario não vira bloqueio: explica a confirmação de conta", () => {
    const nivelDois = new FalhaDaApi("recusado", 403, "nivel-dois-necessario")
    expect(faltaConfirmarConta(nivelDois)).toBe(true)
    expect(envioRecusado(nivelDois)).toBe(false)
    expect(envioRecusado(new FalhaDaApi("recusado", 403))).toBe(true)
    const texto = mensagemDaFalha(nivelDois, "enviar")
    expect(texto).toContain("verificação de documento")
    expect(texto).toContain("Confirme seu e-mail funcional")
    expect(texto).not.toContain("bloqueada")
    expect(mensagemDaFalha(new FalhaDaApi("recusado", 403), "enviar")).toBe(
      "Não é possível enviar a esta pessoa.",
    )
  })

  it("marca como lida só com a tela visível e quando há mensagem nova ou ao voltar", () => {
    expect(deveMarcarComoLida(true, "m2", "")).toBe(true)
    expect(deveMarcarComoLida(false, "m2", "")).toBe(false)
    expect(deveMarcarComoLida(true, "m2", "m2")).toBe(false)
    expect(deveMarcarComoLida(true, "", "")).toBe(false)
    // Mensagem chegou enquanto oculta: ao voltar a ficar visível, marca.
    expect(deveMarcarComoLida(true, "m3", "m2")).toBe(true)
  })

  it("a consulta periódica para em 401, 403 e 404, e segue em 429, 5xx e rede", () => {
    for (const erro of [
      new FalhaDaApi("sem-sessao", 401),
      new FalhaDaApi("recusado", 403),
      new FalhaDaApi("nao-encontrado", 404),
    ]) {
      expect(paraDeConsultar(erro)).toBe(true)
      expect(intervaloDeAtualizacao(true, 15_000, erro)).toBe(false)
    }
    for (const erro of [
      new FalhaDaApi("limite", 429),
      new FalhaDaApi("indisponivel", 503),
      new FalhaDaApi("rede", 0),
      new Error("x"),
    ]) {
      expect(paraDeConsultar(erro)).toBe(false)
      expect(intervaloDeAtualizacao(true, 15_000, erro)).toBe(15_000)
      expect(reconsultaEmFoco({ state: { error: erro } })).toBe(true)
    }
    // 401, 403 e 404 também não reconsultam por foco nem por reconexão: sem piscar.
    for (const erro of [
      new FalhaDaApi("sem-sessao", 401),
      new FalhaDaApi("recusado", 403),
      new FalhaDaApi("nao-encontrado", 404),
    ]) {
      expect(reconsultaEmFoco({ state: { error: erro } })).toBe(false)
    }
    expect(reconsultaEmFoco({ state: { error: null } })).toBe(true)
    expect(intervaloDeAtualizacao(false, 15_000, null)).toBe(false)
    // 429 com dados em cache mantém a tela; a mensagem fica para o aviso.
    expect(
      telaDaLeitura({
        isError: true,
        error: new FalhaDaApi("limite", 429),
        data: { id: "d1" },
        fetchStatus: "idle",
      }),
    ).toBe("dados")
    expect(
      telaDaLeitura({
        isError: true,
        error: new FalhaDaApi("limite", 429),
        data: undefined,
        fetchStatus: "idle",
      }),
    ).toBe("limite")
  })

  it("bloqueio conclui com aviso e invalidação mesmo sem a tela da conversa", () => {
    const cliente = { invalidateQueries: vi.fn(async () => undefined) }
    const avisar = vi.fn()
    const escopo = "a".repeat(32)
    concluirBloqueio({
      resultado: { tipo: "enviado", valor: undefined },
      acao: "bloquear",
      nome: "Ana Souza",
      cliente,
      escopo,
      avisar,
    })
    expect(cliente.invalidateQueries).toHaveBeenCalledWith({
      queryKey: chaveDosBloqueios(escopo),
    })
    expect(avisar).toHaveBeenCalledWith({
      texto: "Você bloqueou Ana Souza. A conversa fica fechada nos dois sentidos.",
    })
    cliente.invalidateQueries.mockClear()
    avisar.mockClear()
    concluirBloqueio({
      resultado: { tipo: "falha", falha: new FalhaDaApi("rede", 0) },
      acao: "desbloquear",
      nome: "Ana Souza",
      cliente,
      escopo,
      avisar,
    })
    expect(cliente.invalidateQueries).not.toHaveBeenCalled()
    expect(avisar).toHaveBeenCalledWith({
      texto: "Sem conexão. Confira a internet e tente de novo.",
      tipo: "erro",
    })
  })

  it("guarda o envio em curso e o erro no cache, visíveis depois de sair e voltar", () => {
    const cliente = new QueryClient()
    const escopo = "a".repeat(32)
    expect(lerEstadoDoEnvio(cliente, escopo, "c-7")).toEqual(ENVIO_OCIOSO)
    guardarEstadoDoEnvio(cliente, escopo, "c-7", {
      enviando: true,
      erro: "",
      recusada: false,
      verificacao: false,
    })
    // Sair durante o envio: quem volta lê o envio em curso do cache.
    expect(lerEstadoDoEnvio(cliente, escopo, "c-7").enviando).toBe(true)
    const ouvinte = vi.fn()
    const parar = acompanharEstadoDoEnvio(cliente, escopo, "c-7", ouvinte)
    guardarEstadoDoEnvio(cliente, escopo, "c-7", {
      enviando: false,
      erro: "Não foi possível enviar. Seu texto foi mantido.",
      recusada: false,
      verificacao: false,
    })
    expect(ouvinte).toHaveBeenCalled()
    expect(lerEstadoDoEnvio(cliente, escopo, "c-7").erro).toBe(
      "Não foi possível enviar. Seu texto foi mantido.",
    )
    // Outra conta e outra conversa não leem esse estado.
    expect(lerEstadoDoEnvio(cliente, "b".repeat(32), "c-7")).toEqual(ENVIO_OCIOSO)
    expect(lerEstadoDoEnvio(cliente, escopo, "c-8")).toEqual(ENVIO_OCIOSO)
    parar()
    const chamadas = ouvinte.mock.calls.length
    guardarEstadoDoEnvio(cliente, escopo, "c-7", ENVIO_OCIOSO)
    expect(ouvinte.mock.calls.length).toBe(chamadas)
  })

  it("confirma a mensagem cancelando a leitura em voo, grava no cache e relê depois", async () => {
    const escopo = "a".repeat(32)
    const conversaId = "c-9"
    const cliente = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 0 } },
    })
    const chave = chaveDaConversa(escopo, conversaId)
    const base = (lista: readonly Mensagem[]): DetalheDaConversa => ({
      conversa: {
        id: conversaId,
        nome: "Ana Souza",
        outroId: "u-ana",
        tipo: "listing",
        contextoId: "a1",
        ultima: "Oi",
        ultimaEm: "2026-12-23T12:00:00.000Z",
        porLer: false,
      },
      mensagens: lista,
      anterior: null,
    })
    cliente.setQueryData(chave, base([mensagem("m1")]))
    let sinalDaLeitura: AbortSignal | undefined
    let leituras = 0
    const leitura = cliente.fetchQuery({
      queryKey: chave,
      queryFn: (contextoDaLeitura) => {
        leituras += 1
        if (leituras === 1) {
          sinalDaLeitura = contextoDaLeitura.signal ?? undefined
          return new Promise<DetalheDaConversa>(() => {})
        }
        return Promise.resolve(base([mensagem("m1"), mensagem("m2")]))
      },
    })
    await Promise.resolve()
    await Promise.resolve()
    await confirmarMensagemNaConversa(cliente, escopo, conversaId, mensagem("m2"))
    const sinalUsado: AbortSignal | null = sinalDaLeitura ?? null
    expect(sinalUsado?.aborted).toBe(true)
    const noCache = cliente.getQueryData<DetalheDaConversa>(chave)
    expect(noCache?.mensagens.map((item) => item.id)).toEqual(["m1", "m2"])
    // A releitura depois da confirmação acontece (a leitura antiga foi cancelada).
    await vi.waitFor(() => expect(leituras).toBe(2))
    await leitura.catch(() => undefined)
    expect(
      cliente.getQueryData<DetalheDaConversa>(chave)?.mensagens.map((item) => item.id),
    ).toEqual(["m1", "m2"])
  })
})
