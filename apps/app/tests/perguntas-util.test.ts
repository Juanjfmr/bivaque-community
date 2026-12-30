import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { PerguntaDaConversa, RespostaDaConversa } from "@/lib/dados/perguntas"
import { ProvedorDeAvisos } from "@/src/ds"
import { chaveDaPergunta } from "@/src/perguntas/consulta"
import { marcarUtil } from "@/src/perguntas/util"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { Resposta } from "@/src/telas/comunidade/Resposta"

const ESCOPO = "a".repeat(32)
const PERGUNTA = "p1"
const RESPOSTA: RespostaDaConversa = {
  id: "r1",
  corpo: "Atendeu bem.",
  autor: "Família Teste",
  autorId: "u2",
  propria: false,
  criadaEm: "2026-12-26T12:00:00.000Z",
  removida: false,
  editada: false,
  verbete: null,
  negocio: null,
  util: { total: 4, minha: false, podeMarcar: true },
}

let cliente: QueryClient
const avisar = vi.fn()
const util = () =>
  cliente.getQueryData<PerguntaDaConversa>(chaveDaPergunta(ESCOPO, PERGUNTA))?.respostas[0]?.util
const tocar = (marcar: boolean, gravar: () => Promise<boolean>) =>
  marcarUtil({
    cliente,
    escopo: ESCOPO,
    perguntaId: PERGUNTA,
    respostaId: RESPOSTA.id,
    marcar,
    avisar,
    gravar,
  })

beforeEach(() => {
  avisar.mockReset()
  fixarEscopoDaConta(ESCOPO)
  cliente = new QueryClient()
  cliente.setQueryData(chaveDaPergunta(ESCOPO, PERGUNTA), {
    pergunta: { id: PERGUNTA },
    respostas: [RESPOSTA],
  })
})

describe("Útil na resposta", () => {
  it("soma na hora, avisa e o Desfazer grava de volta", async () => {
    const gravar = vi.fn(async () => {
      expect(util()).toMatchObject({ total: 5, minha: true })
      return true
    })
    await tocar(true, gravar)
    const aviso = avisar.mock.calls[0]?.[0]
    expect(aviso.texto).toBe("Você marcou como útil")
    gravar.mockImplementation(async () => false)
    aviso.desfazer()
    await vi.waitFor(() => expect(avisar).toHaveBeenCalledTimes(2))
    expect(gravar).toHaveBeenLastCalledWith(PERGUNTA, RESPOSTA.id, false)
    expect(util()).toMatchObject({ total: 4, minha: false })
  })

  it("a recusa devolve o número e diz o motivo", async () => {
    await tocar(true, async () => {
      throw new FalhaDaApi("recusado", 403)
    })
    expect(util()).toEqual(RESPOSTA.util)
    expect(avisar).toHaveBeenCalledWith({
      texto: "Não foi possível marcar a resposta. Tente de novo.",
      tipo: "erro",
    })
  })

  it("dois toques gravam uma vez", async () => {
    const gravar = vi.fn(() => new Promise<boolean>((ok) => setTimeout(() => ok(true), 20)))
    await Promise.all([tocar(true, gravar), tocar(true, gravar)])
    expect(gravar).toHaveBeenCalledTimes(1)
    expect(util()?.total).toBe(5)
  })

  it("mostra o botão a quem pode marcar e nada a quem não pode", () => {
    const tela = (resposta: RespostaDaConversa) =>
      renderToStaticMarkup(
        createElement(
          QueryClientProvider,
          { client: cliente },
          createElement(
            ProvedorDeAvisos,
            null,
            createElement(Resposta, {
              perguntaId: PERGUNTA,
              resposta,
              resolveu: false,
              podeMarcar: false,
              marcando: false,
              aoMarcarResolvida: () => {},
              aoDenunciar: () => {},
              avisada: false,
              aoAbrirPerfil: () => {},
            }),
          ),
        ),
      )
    const html = tela(RESPOSTA)
    expect(html).toContain('aria-pressed="false"')
    expect(html).toContain("Útil")
    expect(html).toContain(">4<")
    const semPoder = { ...RESPOSTA.util, podeMarcar: false }
    expect(tela({ ...RESPOSTA, propria: true, util: semPoder })).not.toContain("Útil")
  })
})
