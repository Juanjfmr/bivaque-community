import { QueryClient, QueryObserver } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { descricaoDaAjuda } from "@/src/ajuda/descricao"
import { progressoInicial } from "@/src/entrada/estrutura/fluxo"
import type { Sessao } from "@/src/sessao/sessao"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"
import { CONSULTA_DA_SESSAO_SEM_BUSCA } from "@/src/telas/ajuda/FolhaFalar"

const CONTA = "a".repeat(32)
const conta: Sessao = { estado: "conta", escopo: CONTA, nivel: 2 }
const visitante: Sessao = { estado: "visitante" }
const entrada: Sessao = {
  estado: "entrada",
  escopo: CONTA,
  passo: "vinculo",
  nivel: 0,
  progresso: { ...progressoInicial(), autenticado: true, etapa: "vinculo" },
}

afterEach(() => vi.unstubAllGlobals())

describe("folha de ajuda não dispara leitura de sessão", () => {
  it("a consulta da folha lê o cache com a busca desligada e não chama a rede", async () => {
    const buscar = vi.fn(async () => new Response("{}", { status: 503 }))
    vi.stubGlobal("fetch", buscar)
    const cliente = new QueryClient()
    cliente
      .getQueryCache()
      .build(cliente, { queryKey: CHAVE_DA_SESSAO })
      .setState({
        status: "error",
        error: new Error("503"),
        fetchStatus: "idle",
        data: undefined,
        dataUpdatedAt: 0,
      })

    expect(CONSULTA_DA_SESSAO_SEM_BUSCA.enabled).toBe(false)
    const observador = new QueryObserver(cliente, CONSULTA_DA_SESSAO_SEM_BUSCA)
    const cancelar = observador.subscribe(() => {})
    await new Promise((resolver) => setTimeout(resolver, 20))
    expect(observador.getCurrentResult().data).toBeUndefined()
    expect(buscar).not.toHaveBeenCalled()
    cancelar()

    // Controle positivo: a mesma consulta com a busca ligada chamaria a rede.
    const clienteComBusca = new QueryClient()
    clienteComBusca
      .getQueryCache()
      .build(clienteComBusca, { queryKey: CHAVE_DA_SESSAO })
      .setState({
        status: "error",
        error: new Error("503"),
        fetchStatus: "idle",
        data: undefined,
        dataUpdatedAt: 0,
      })
    const comBusca = new QueryObserver(clienteComBusca, {
      ...CONSULTA_DA_SESSAO_SEM_BUSCA,
      enabled: true,
    })
    const cancelarComBusca = comBusca.subscribe(() => {})
    await new Promise((resolver) => setTimeout(resolver, 20))
    expect(buscar).toHaveBeenCalledTimes(2)
    cancelarComBusca()
  })
})

describe("descrição da folha diz onde a resposta aparece de verdade", () => {
  it("conta completa, entrada incompleta, visitante e sessão desconhecida", () => {
    expect(descricaoDaAjuda(conta, "conta", false, null)).toBe(
      "A resposta chega nos seus avisos, aqui no app.",
    )
    expect(descricaoDaAjuda(entrada, "conta", false, null)).toBe(
      "A resposta aparece em Suas mensagens, aqui na Ajuda.",
    )
    expect(descricaoDaAjuda(visitante, "visitante", false, null)).toBe(
      "A resposta chega no contato que você deixar.",
    )
    const desconhecida = descricaoDaAjuda(undefined, "desconhecida", false, null)
    expect(desconhecida).toContain("Suas mensagens")
    expect(desconhecida).toContain("contato")
    // Conta que descobre não ter sessão: passa a pedir contato.
    expect(descricaoDaAjuda(conta, "conta", true, null)).toBe(
      "A resposta chega no contato que você deixar.",
    )
    expect(descricaoDaAjuda(undefined, "desconhecida", true, null)).toBe(
      "A resposta chega no contato que você deixar.",
    )
  })

  it("no sucesso, a frase segue o tipo de resposta do servidor", () => {
    expect(descricaoDaAjuda(conta, "conta", false, { tipo: "conta", id: "a1" })).toBe(
      "A resposta chega nos seus avisos, aqui no app.",
    )
    expect(descricaoDaAjuda(entrada, "conta", false, { tipo: "conta", id: "a1" })).toBe(
      "A resposta aparece em Suas mensagens, aqui na Ajuda.",
    )
    expect(descricaoDaAjuda(undefined, "desconhecida", false, { tipo: "conta", id: "a1" })).toBe(
      "A resposta aparece em Suas mensagens, aqui na Ajuda.",
    )
    expect(descricaoDaAjuda(visitante, "visitante", false, { tipo: "visitante" })).toBe(
      "A resposta chega no contato que você deixou.",
    )
  })
})
