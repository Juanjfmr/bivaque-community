import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement, type ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => () => {} }))

import type { Negocio } from "@/lib/dados/negocios"
import { chaveDaBusca } from "@/src/busca/consulta"
import { chaveDaFicha } from "@/src/negocios/consulta"
import { abrirJaIndicando, consumirJaIndicando } from "@/src/perguntas/navegacao"
import {
  linkParaMandarNegocio,
  podeEnviarResposta,
  TEXTO_SO_COM_NEGOCIO,
  textoDaResposta,
} from "@/src/perguntas/negocioDaResposta"
import { ultimaPalavra } from "@/src/perguntas/sugestoes"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { NegocioCitado } from "@/src/telas/comunidade/NegocioCitado"
import { SemResposta } from "@/src/telas/comunidade/SemResposta"

const CONTA = "a".repeat(32)
const ID = "90000000-0000-4000-8000-000000000001"
const NEGOCIO = { id: ID, nome: "Clima Eletricista", categoria: "assistencia_tecnica" }
const TELEFONE = "+5592981110001"

let cliente: QueryClient
beforeEach(() => {
  fixarEscopoDaConta(CONTA)
  cliente = new QueryClient()
})
const renderizar = (tela: ReactElement) =>
  renderToStaticMarkup(createElement(QueryClientProvider, { client: cliente }, tela))

describe("a resposta com negócio", () => {
  it("só o negócio já é resposta; sem ele vale a régua do texto", () => {
    expect(podeEnviarResposta("", NEGOCIO)).toBe(true)
    expect(textoDaResposta(" ", NEGOCIO)).toBe(TEXTO_SO_COM_NEGOCIO)
    expect(podeEnviarResposta("", null)).toBe(false)
    expect(podeEnviarResposta("oi", NEGOCIO)).toBe(false)
    expect(textoDaResposta(" Atendeu bem. ", NEGOCIO)).toBe("Atendeu bem.")
  })

  it("a mensagem leva nome, tipo e link, e nenhum telefone", () => {
    const texto = decodeURIComponent(linkParaMandarNegocio(NEGOCIO) ?? "")
    expect(texto).toMatch(/^https:\/\/wa\.me\/\?text=Clima Eletricista, /)
    expect(texto).toContain(`/app/negocio/${ID}`)
    expect(texto).not.toMatch(/\+?55\d{10,11}/)
  })

  it("o cartão abre a página e manda no WhatsApp; indisponível não tem ação", () => {
    const html = renderizar(createElement(NegocioCitado, { negocio: NEGOCIO }))
    expect(html).toContain("Clima Eletricista")
    expect(html).toContain("Mandar no WhatsApp")
    expect(html).not.toContain("ila")
    const doVizinho = createElement(NegocioCitado, { negocio: { ...NEGOCIO, vila: "mora" } })
    expect(renderizar(doVizinho)).toContain("Na Vila Ajuricaba")
    const semAcesso = renderizar(
      createElement(NegocioCitado, { negocio: { id: null, nome: "", categoria: "" } }),
    )
    expect(semAcesso).toContain("não está mais disponível")
    expect(semAcesso).not.toContain("<button")
  })

  it("Eu conheço alguém abre a escolha uma vez, só naquela pergunta", () => {
    abrirJaIndicando("p1")
    expect(consumirJaIndicando("p2")).toBe(false)
    expect(consumirJaIndicando("p1")).toBe(true)
    expect(consumirJaIndicando("p1")).toBe(false)
  })

  it("a última palavra serve de busca, menos a curta e a comum", () => {
    expect(ultimaPalavra("Chama a Doce Aroma")).toBe("Aroma")
    expect(ultimaPalavra("fala com")).toBe("")
    expect(ultimaPalavra("")).toBe("")
  })
})

describe("quem pode resolver, sem resposta ainda", () => {
  const tela = (propria: boolean, seguem = 0) =>
    createElement(SemResposta, {
      propria,
      cidade: "Manaus",
      texto: "Alguém indica eletricista?",
      seguem,
      escolhido: null,
      aoEscolher: () => {},
      enviar: () => {},
    })
  const semear = (telefone: string | null) => {
    cliente.setQueryData(chaveDaBusca(CONTA, "eletric"), {
      negocios: [{ ...NEGOCIO, bairro: null, indicacoes: 0 }],
    })
    cliente.setQueryData(chaveDaFicha(CONTA, ID), {
      ...NEGOCIO,
      telefone,
      telefoneSecundario: null,
    } as Negocio)
  }

  it("quem perguntou chama pelo WhatsApp, sem ver o número na tela", () => {
    semear(TELEFONE)
    const html = renderizar(tela(true))
    expect(html).toContain('aria-label="Chamar Clima Eletricista no WhatsApp"')
    expect(html).not.toContain("5592981110001")
  })

  it("sem telefone para esta pessoa, ou só fixo, não há botão de chamar", () => {
    for (const telefone of [null, "+559236110001"]) {
      semear(telefone)
      const html = renderizar(tela(true))
      expect(html).toContain("Clima Eletricista")
      expect(html).not.toContain("Chamar Clima")
    }
  })

  it("os outros indicam, e só o plural diz quantas famílias querem saber", () => {
    semear(TELEFONE)
    const html = renderizar(tela(false, 3))
    expect(html).toContain('aria-label="Indicar Clima Eletricista"')
    expect(html).toContain("3 famílias querem saber.")
    expect(html).not.toContain("Chamar Clima")
    expect(renderizar(tela(false, 1))).not.toContain("querem saber")
  })
})
