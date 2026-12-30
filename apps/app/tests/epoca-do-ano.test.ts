import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { rotuloDaCategoria } from "@/src/inicio/categorias"
import { epocaDe } from "@/src/inicio/epoca"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import FaixaDaEpoca from "@/src/telas/explorar/FaixaDaEpoca"
import { dispensar } from "@/src/voce/dispensados"

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }))

const CONTA = "e".repeat(32)
const em = (ano: number, mes: number, dia: number) => new Date(ano, mes - 1, dia, 12)

describe("época do ano", () => {
  it.each([
    [em(2026, 11, 30), undefined],
    [em(2026, 12, 1), "natal"],
    [em(2026, 12, 24), "natal"],
    [em(2026, 12, 25), "mudanca"],
    [em(2027, 1, 14), "mudanca"],
    [em(2027, 1, 15), "aulas"],
    [em(2027, 2, 20), "aulas"],
    [em(2027, 2, 21), undefined],
    [em(2027, 6, 19), undefined],
    [em(2027, 6, 20), "mudanca"],
    [em(2027, 7, 14), "mudanca"],
    [em(2027, 7, 15), "aulas"],
    [em(2027, 8, 5), "aulas"],
    [em(2027, 8, 6), undefined],
  ])("%s", (dia, esperada) => {
    expect(epocaDe(dia)?.id).toBe(esperada)
  })

  it("conta os dias que faltam para o Natal", () => {
    expect(epocaDe(em(2026, 12, 24))?.titulo).toBe("Amanhã é Natal")
    expect(epocaDe(em(2026, 12, 23))?.titulo).toBe("Faltam 2 dias para o Natal")
  })

  it("a mesma época tem uma chave só na virada do ano, e outra no meio do ano", () => {
    const chave = epocaDe(em(2026, 12, 31))?.chave
    expect(epocaDe(em(2027, 1, 1))?.chave).toBe(chave)
    expect(epocaDe(em(2027, 7, 1))?.chave).not.toBe(chave)
    expect(epocaDe(em(2027, 12, 31))?.chave).not.toBe(chave)
  })

  it("todo serviço leva a uma categoria que existe, com imagem ou ícone", () => {
    for (const dia of [em(2026, 12, 1), em(2027, 1, 1), em(2027, 2, 1)]) {
      for (const servico of epocaDe(dia)?.servicos ?? []) {
        const categoria = new URL(servico.destino, "https://app.local").searchParams.get(
          "categoria",
        )
        expect(rotuloDaCategoria(categoria ?? "")).not.toBe(categoria ?? "")
        expect(servico.imagem || servico.icone).toBeTruthy()
      }
    }
  })
})

describe("faixa da época no Explorar", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    fixarEscopoDaConta(CONTA)
    const guardado = new Map<string, string>()
    const localStorage = {
      getItem: (chave: string) => guardado.get(chave) ?? null,
      setItem: (chave: string, valor: string) => guardado.set(chave, valor),
      removeItem: (chave: string) => guardado.delete(chave),
    }
    vi.stubGlobal("window", { localStorage })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  const faixa = (chegando = false) =>
    renderToStaticMarkup(createElement(FaixaDaEpoca, { chegando, perguntar: vi.fn() }))

  it("mostra os três caminhos, a pergunta e o desapego", () => {
    vi.setSystemTime(em(2026, 12, 30))
    const html = faixa()
    for (const texto of [
      "Época de mudança",
      "Frete",
      "Montar móveis",
      "Faxina",
      "Perguntar às famílias",
      "Anunciar um desapego",
      "Tirar Época de mudança",
    ])
      expect(html).toContain(texto)
  })

  it("não aparece fora da época, para quem já está de mudança, nem depois de tirada", () => {
    vi.setSystemTime(em(2026, 10, 1))
    expect(faixa()).toBe("")
    vi.setSystemTime(em(2026, 12, 30))
    expect(faixa(true)).toBe("")
    dispensar(CONTA, epocaDe()?.chave ?? "")
    expect(faixa()).toBe("")
  })
})
