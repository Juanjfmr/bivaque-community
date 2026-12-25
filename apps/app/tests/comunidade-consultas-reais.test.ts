import { QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { PerguntaDaConversa } from "@/lib/dados/perguntas"
import { ProvedorDeAvisos, useAvisos } from "@/src/ds"
import { chaveDaPergunta } from "@/src/perguntas/consulta"
import {
  avisaComDados,
  escondeDadosPorPermissao,
  pausadaSemDado,
  telaDaLeitura,
} from "@/src/perguntas/estado"
import { LIMITE_DA_BUSCA } from "@/src/perguntas/lista"
import {
  acompanharRascunhoDeResposta,
  apagarRascunhoDeResposta,
  guardarRascunhoDeResposta,
  lerRascunhoDeResposta,
} from "@/src/perguntas/rascunhoResposta"
import { fixarEscopoDaConta, limparCache } from "@/src/sessao/cache"
import { BotaoSalvarDaPergunta, rotuloDaSalva } from "@/src/telas/comunidade/BotaoSalvarDaPergunta"
import { ComporResposta } from "@/src/telas/comunidade/ComporResposta"

const CONTA_A = "a".repeat(32)
const CONTA_B = "b".repeat(32)

function conversa(id: string, salva: boolean): PerguntaDaConversa {
  return {
    pergunta: {
      id,
      titulo: `Pergunta ${id}`,
      corpo: "",
      assunto: "",
      criadaEm: "2026-12-23T12:00:00.000Z",
      editada: false,
      resolvida: false,
      resolvidaPorResposta: null,
      propria: false,
      autor: "Ana",
      autorId: "u-ana",
      cidade: "Manaus",
      grupo: null,
      salva,
      seguem: 0,
    },
    respostas: [],
  }
}

describe("rascunho de resposta por conta e pergunta", () => {
  it("guarda em memória isolado por conta e pergunta, sem passar de uma para outra", () => {
    const cliente = new QueryClient()
    guardarRascunhoDeResposta(cliente, CONTA_A, "p1", "texto da conta A")
    expect(lerRascunhoDeResposta(cliente, CONTA_A, "p1")).toBe("texto da conta A")
    expect(lerRascunhoDeResposta(cliente, CONTA_A, "p2")).toBe("")
    expect(lerRascunhoDeResposta(cliente, CONTA_B, "p1")).toBe("")

    guardarRascunhoDeResposta(cliente, CONTA_A, "p1", "")
    expect(lerRascunhoDeResposta(cliente, CONTA_A, "p1")).toBe("")
    guardarRascunhoDeResposta(cliente, CONTA_A, "p1", "outro")
    apagarRascunhoDeResposta(cliente, CONTA_A, "p1")
    expect(lerRascunhoDeResposta(cliente, CONTA_A, "p1")).toBe("")
  })

  it("sair da conta limpa os rascunhos de resposta do cache", () => {
    const cliente = new QueryClient()
    guardarRascunhoDeResposta(cliente, CONTA_A, "p1", "texto A")
    limparCache(cliente)
    expect(lerRascunhoDeResposta(cliente, CONTA_A, "p1")).toBe("")
  })

  it("não expira pelo gcTime padrão de 5 min sem observador; sair da conta ainda limpa", () => {
    vi.useFakeTimers()
    try {
      const cliente = new QueryClient({ defaultOptions: { queries: { gcTime: 5 * 60 * 1000 } } })
      guardarRascunhoDeResposta(cliente, CONTA_A, "p1", "texto guardado")
      vi.advanceTimersByTime(5 * 60 * 1000 + 1)
      expect(lerRascunhoDeResposta(cliente, CONTA_A, "p1")).toBe("texto guardado")
      limparCache(cliente)
      expect(lerRascunhoDeResposta(cliente, CONTA_A, "p1")).toBe("")
    } finally {
      vi.useRealTimers()
    }
  })

  it("o texto escrito em A não aparece em B e volta ao alternar", () => {
    fixarEscopoDaConta(CONTA_A)
    const cliente = new QueryClient()
    guardarRascunhoDeResposta(cliente, CONTA_A, "p1", "texto digitado em A")
    const renderizar = (id: string) =>
      renderToStaticMarkup(
        createElement(
          QueryClientProvider,
          { client: cliente },
          createElement(
            ProvedorDeAvisos,
            null,
            createElement(ComporResposta, {
              perguntaId: id,
              negocio: null,
              aoMudarNegocio: () => {},
              aoIndicar: () => {},
            }),
          ),
        ),
      )
    expect(renderizar("p1")).toContain("texto digitado em A")
    expect(renderizar("p2")).not.toContain("texto digitado em A")
    expect(renderizar("p1")).toContain("texto digitado em A")
  })

  it("sair e reabrir durante o envio limpa o campo quando o rascunho é apagado", () => {
    const cliente = new QueryClient()
    guardarRascunhoDeResposta(cliente, CONTA_A, "p1", "texto antigo")
    // Instância A iniciou o envio e saiu da tela com o texto antigo.
    const enviado = lerRascunhoDeResposta(cliente, CONTA_A, "p1")
    // Instância B reabriu a pergunta antes da confirmação e acompanha o cache.
    let textoNaTela = lerRascunhoDeResposta(cliente, CONTA_A, "p1")
    const parar = acompanharRascunhoDeResposta(cliente, CONTA_A, "p1", () => {
      textoNaTela = ""
    })
    expect(textoNaTela).toBe("texto antigo")

    apagarRascunhoDeResposta(cliente, CONTA_A, "p1", enviado)

    expect(lerRascunhoDeResposta(cliente, CONTA_A, "p1")).toBe("")
    expect(textoNaTela).toBe("")
    parar()
  })

  it("a confirmação do envio antigo não apaga texto novo digitado na tela reaberta", () => {
    const cliente = new QueryClient()
    guardarRascunhoDeResposta(cliente, CONTA_A, "p1", "texto antigo")
    let textoNaTela = lerRascunhoDeResposta(cliente, CONTA_A, "p1")
    const parar = acompanharRascunhoDeResposta(cliente, CONTA_A, "p1", () => {
      textoNaTela = ""
    })
    textoNaTela = "texto novo"
    guardarRascunhoDeResposta(cliente, CONTA_A, "p1", textoNaTela)

    apagarRascunhoDeResposta(cliente, CONTA_A, "p1", "texto antigo")

    expect(lerRascunhoDeResposta(cliente, CONTA_A, "p1")).toBe("texto novo")
    expect(textoNaTela).toBe("texto novo")
    parar()
  })
})

function UsuarioDeAviso() {
  const avisar = useAvisos()
  return createElement("span", null, typeof avisar)
}

describe("salvar na linha e limite da busca", () => {
  it("o botão de salvar diz de qual pergunta é", () => {
    expect(rotuloDaSalva("Eletricista no sábado?", false)).toBe(
      "Salvar pergunta: Eletricista no sábado?",
    )
    expect(rotuloDaSalva("Eletricista no sábado?", true)).toBe(
      "Remover dos salvos: Eletricista no sábado?",
    )
    const html = renderToStaticMarkup(
      createElement(BotaoSalvarDaPergunta, {
        titulo: "Eletricista no sábado?",
        salva: false,
        salvando: true,
        aoAlternar: () => {},
      }),
    )
    expect(html).toContain('aria-label="Salvar pergunta: Eletricista no sábado?"')
    expect(html).toContain("aria-busy")
    const outro = renderToStaticMarkup(
      createElement(BotaoSalvarDaPergunta, {
        titulo: "Outra pergunta",
        salva: true,
        salvando: false,
        aoAlternar: () => {},
      }),
    )
    expect(outro).not.toContain("aria-busy")
  })

  it("a busca avisa a partir de 20 perguntas", () => {
    expect(LIMITE_DA_BUSCA).toBe(20)
  })
})

describe("avisos na moldura", () => {
  it("provedor aninhado não quebra o filho que usa avisos", () => {
    const html = renderToStaticMarkup(
      createElement(
        ProvedorDeAvisos,
        null,
        createElement(ProvedorDeAvisos, null, createElement(UsuarioDeAviso)),
      ),
    )
    expect(html).toContain("function")
  })
})

function resultadoCom(partes: {
  data?: PerguntaDaConversa
  error?: unknown
  fetchStatus: "idle" | "paused"
}) {
  const cliente = new QueryClient()
  const chave = chaveDaPergunta(CONTA_A, "p1")
  const query = cliente.getQueryCache().build(cliente, {
    queryKey: chave,
    queryFn: () => new Promise<PerguntaDaConversa>(() => {}),
  })
  query.setState({
    ...(partes.data !== undefined ? { data: partes.data, dataUpdatedAt: Date.now() } : {}),
    ...(partes.error !== undefined ? { error: partes.error, errorUpdatedAt: Date.now() } : {}),
    status:
      partes.error !== undefined ? "error" : partes.data !== undefined ? "success" : "pending",
    fetchStatus: partes.fetchStatus,
  } as never)
  return new QueryObserver(cliente, { queryKey: chave }).getCurrentResult()
}

describe("tela da pergunta com QueryClient real", () => {
  it("com dado em cache, só 404 e 401/403 trocam a tela; falha comum mantém a conversa", () => {
    const dados = conversa("p1", false)
    expect(
      telaDaLeitura(
        resultadoCom({ data: dados, error: new FalhaDaApi("rede", 0), fetchStatus: "idle" }),
      ),
    ).toBe("dados")
    expect(
      telaDaLeitura(
        resultadoCom({
          data: dados,
          error: new FalhaDaApi("indisponivel", 503),
          fetchStatus: "idle",
        }),
      ),
    ).toBe("dados")
    expect(
      telaDaLeitura(
        resultadoCom({
          data: dados,
          error: new FalhaDaApi("recusado", 403),
          fetchStatus: "idle",
        }),
      ),
    ).toBe("sem-permissao")
    expect(
      telaDaLeitura(
        resultadoCom({
          data: dados,
          error: new FalhaDaApi("sem-sessao", 401),
          fetchStatus: "idle",
        }),
      ),
    ).toBe("sem-permissao")
    expect(
      telaDaLeitura(
        resultadoCom({
          data: dados,
          error: new FalhaDaApi("nao-encontrado", 404),
          fetchStatus: "idle",
        }),
      ),
    ).toBe("indisponivel")
  })

  it("pausada sem dado é sem conexão; pausada com dado mantém a conversa", () => {
    const pausada = resultadoCom({ fetchStatus: "paused" })
    expect(pausadaSemDado(pausada)).toBe(true)
    expect(telaDaLeitura(pausada)).toBe("sem-conexao")

    const comDado = resultadoCom({ data: conversa("p1", false), fetchStatus: "paused" })
    expect(pausadaSemDado(comDado)).toBe(false)
    expect(telaDaLeitura(comDado)).toBe("dados")
  })

  it("401/403 na releitura esconde os dados; outra falha mantém e avisa", () => {
    const dados = conversa("p1", false)
    const semPermissao = resultadoCom({
      data: dados,
      error: new FalhaDaApi("recusado", 403),
      fetchStatus: "idle",
    })
    expect(escondeDadosPorPermissao(semPermissao)).toBe(true)
    expect(avisaComDados(semPermissao)).toBe(false)

    const comum = resultadoCom({
      data: dados,
      error: new FalhaDaApi("indisponivel", 503),
      fetchStatus: "idle",
    })
    expect(escondeDadosPorPermissao(comum)).toBe(false)
    expect(avisaComDados(comum)).toBe(true)
    expect(
      escondeDadosPorPermissao(
        resultadoCom({ error: new FalhaDaApi("sem-sessao", 401), fetchStatus: "idle" }),
      ),
    ).toBe(true)
  })
})
