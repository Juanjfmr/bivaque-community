import { QueryClient, QueryObserver } from "@tanstack/react-query"
import { describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { PerguntaDaConversa } from "@/lib/dados/perguntas"
import type { NovoAviso } from "@/src/ds"
import { chaveDaPergunta, chaveDasSalvas } from "@/src/perguntas/consulta"
import { alternarSalvaDaPergunta, estadoDaSalva } from "@/src/perguntas/salvar"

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

function retrato(cliente: QueryClient, escopo: string, id: string) {
  const chave = chaveDaPergunta(escopo, id)
  if (cliente.getQueryData(chave) !== undefined) return
  cliente.setQueryData(chave, conversa(id, false))
}

function gravacaoRetida() {
  const pendentes = new Map<
    string,
    { resolver: (valor: unknown) => void; rejeitar: (falha: unknown) => void }
  >()
  const chamadas: string[] = []
  return {
    chamadas,
    gravar(chave: string) {
      chamadas.push(chave)
      return new Promise<unknown>((resolver, rejeitar) => {
        pendentes.set(chave, { resolver, rejeitar })
      })
    },
    liberar(chave: string, falha?: unknown) {
      const pendente = pendentes.get(chave)
      if (pendente === undefined) return
      pendentes.delete(chave)
      if (falha === undefined) pendente.resolver(true)
      else pendente.rejeitar(falha)
    },
  }
}

describe("salvar pergunta com QueryClient real", () => {
  it("uma trava por conta e pergunta: o segundo toque é ignorado e só grava uma vez", async () => {
    const cliente = new QueryClient()
    retrato(cliente, CONTA_A, "p1")
    cliente.setQueryData(chaveDasSalvas(CONTA_A), [])
    const gravacao = gravacaoRetida()
    const avisos: NovoAviso[] = []
    const opcoes = {
      cliente,
      escopo: CONTA_A,
      id: "p1",
      salvaAtual: false,
      avisar: (aviso: NovoAviso) => avisos.push(aviso),
      gravar: () => gravacao.gravar("p1:true"),
    }
    const primeiro = alternarSalvaDaPergunta(opcoes)
    const segundo = await alternarSalvaDaPergunta(opcoes)
    expect(segundo).toEqual({ tipo: "ignorado" })
    await vi.waitFor(() => expect(gravacao.chamadas).toEqual(["p1:true"]))
    expect(cliente.getQueryData(chaveDasSalvas(CONTA_A))).toEqual(["p1"])
    expect(
      (cliente.getQueryData(chaveDaPergunta(CONTA_A, "p1")) as PerguntaDaConversa).pergunta.salva,
    ).toBe(true)

    gravacao.liberar("p1:true")
    expect(await primeiro).toEqual({ tipo: "sucesso" })
    expect(avisos[0]?.texto).toContain("salva")
    const querySalvas = cliente.getQueryCache().find({ queryKey: chaveDasSalvas(CONTA_A) })
    expect(querySalvas?.state.isInvalidated).toBe(true)
  })

  it("contas e perguntas diferentes gravam em paralelo; recusa reverte e invalida", async () => {
    const cliente = new QueryClient()
    retrato(cliente, CONTA_A, "p1")
    retrato(cliente, CONTA_A, "p2")
    retrato(cliente, CONTA_B, "p1")
    cliente.setQueryData(chaveDasSalvas(CONTA_A), [])
    cliente.setQueryData(chaveDasSalvas(CONTA_B), [])
    const gravacao = gravacaoRetida()
    const avisos: NovoAviso[] = []
    const avisar = (aviso: NovoAviso) => avisos.push(aviso)

    const a = alternarSalvaDaPergunta({
      cliente,
      escopo: CONTA_A,
      id: "p1",
      salvaAtual: false,
      avisar,
      gravar: () => gravacao.gravar("A:p1"),
    })
    const b = alternarSalvaDaPergunta({
      cliente,
      escopo: CONTA_A,
      id: "p2",
      salvaAtual: false,
      avisar,
      gravar: () => gravacao.gravar("A:p2"),
    })
    const c = alternarSalvaDaPergunta({
      cliente,
      escopo: CONTA_B,
      id: "p1",
      salvaAtual: false,
      avisar,
      gravar: () => gravacao.gravar("B:p1"),
    })
    await vi.waitFor(() => expect(gravacao.chamadas).toHaveLength(3))
    gravacao.liberar("A:p1", new FalhaDaApi("rede", 0))
    gravacao.liberar("A:p2")
    gravacao.liberar("B:p1")
    expect(await a).toEqual({
      tipo: "recusa",
      mensagem: "Sem conexão. Confira a internet e tente de novo.",
    })
    expect(await b).toEqual({ tipo: "sucesso" })
    expect(await c).toEqual({ tipo: "sucesso" })
    expect(cliente.getQueryData(chaveDasSalvas(CONTA_A))).toEqual(["p2"])
    expect(cliente.getQueryData(chaveDasSalvas(CONTA_B))).toEqual(["p1"])
    expect(
      (cliente.getQueryData(chaveDaPergunta(CONTA_A, "p1")) as PerguntaDaConversa).pergunta.salva,
    ).toBe(false)
    expect(
      (cliente.getQueryData(chaveDaPergunta(CONTA_A, "p2")) as PerguntaDaConversa).pergunta.salva,
    ).toBe(true)
    expect(avisos.some((aviso) => aviso.tipo === "erro")).toBe(true)
  })

  it("não cria a lista de salvas quando ela ainda é undefined", async () => {
    const cliente = new QueryClient()
    retrato(cliente, CONTA_A, "p1")
    const resultado = await alternarSalvaDaPergunta({
      cliente,
      escopo: CONTA_A,
      id: "p1",
      salvaAtual: false,
      avisar: () => {},
      gravar: async () => true,
    })
    expect(resultado).toEqual({ tipo: "sucesso" })
    expect(cliente.getQueryCache().find({ queryKey: chaveDasSalvas(CONTA_A) })).toBeUndefined()
    expect(estadoDaSalva(undefined, "p1")).toBe("desconhecida")
    expect(estadoDaSalva(["p1"], "p1")).toBe("salva")
    expect(estadoDaSalva([], "p1")).toBe("nao-salva")
  })

  it("cancela leitura em voo antes da mudança otimista", async () => {
    const cliente = new QueryClient()
    retrato(cliente, CONTA_A, "p1")
    cliente.setQueryData(chaveDasSalvas(CONTA_A), [])
    let sinal: AbortSignal | undefined
    const observador = new QueryObserver(cliente, {
      queryKey: chaveDasSalvas(CONTA_A),
      queryFn: ({ signal }) => {
        sinal = signal
        return new Promise<readonly string[]>(() => {})
      },
      retry: false,
      staleTime: 0,
    })
    const cancelar = observador.subscribe(() => {})
    await vi.waitFor(() => expect(sinal).toBeDefined())
    let abortadoAoGravar = false
    const resultado = await alternarSalvaDaPergunta({
      cliente,
      escopo: CONTA_A,
      id: "p1",
      salvaAtual: false,
      avisar: () => {},
      gravar: async () => {
        abortadoAoGravar = sinal?.aborted === true
        return true
      },
    })
    expect(resultado).toEqual({ tipo: "sucesso" })
    expect(abortadoAoGravar).toBe(true)
    expect(cliente.getQueryData(chaveDasSalvas(CONTA_A))).toEqual(["p1"])
    cancelar()
  })
})
