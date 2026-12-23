import { afterEach, describe, expect, it, vi } from "vitest"
import {
  criarFluxoDaBusca,
  ESPERA_DA_BUSCA_MS,
  focoAposApagar,
  termoEmTela,
} from "@/src/busca/fluxo"
import { lerRecentes, registrarRecente } from "@/src/busca/recentes"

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

function montarFluxo(termoInicial = "", local = armazenamento()) {
  const navegar = vi.fn()
  let escopo = "conta-a"
  const fluxo = criarFluxoDaBusca({
    termoInicial,
    escopo: () => escopo,
    navegar,
    armazenamento: () => local,
  })
  return {
    fluxo,
    navegar,
    local,
    trocarEscopo: (novo: string) => {
      escopo = novo
    },
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe("fluxo da Busca com relógio controlado", () => {
  it("digitar espera a pausa; texto novo esconde resultado antigo e limpar limpa tudo na hora", () => {
    vi.useFakeTimers()
    const { fluxo, navegar } = montarFluxo()

    fluxo.digitar("berço")
    expect(fluxo.obterEstado().termo).toBe("")
    expect(termoEmTela(fluxo.obterEstado().texto, fluxo.obterEstado().termo)).toBe("")
    expect(navegar).not.toHaveBeenCalled()

    vi.advanceTimersByTime(ESPERA_DA_BUSCA_MS - 1)
    expect(navegar).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(fluxo.obterEstado().termo).toBe("berço")
    expect(termoEmTela("berço", "berço")).toBe("berço")
    expect(navegar).toHaveBeenCalledWith("/busca?q=ber%C3%A7o")

    // Enquanto o termo novo não chega, o resultado de "berço" não corresponde ao campo.
    fluxo.digitar("berço novo")
    expect(fluxo.obterEstado().termo).toBe("berço")
    expect(termoEmTela("berço novo", fluxo.obterEstado().termo)).toBe("")

    // Limpar o campo apaga termo e endereço na hora, sem esperar nem deixar resultado velho.
    fluxo.digitar("")
    expect(fluxo.obterEstado()).toEqual({ texto: "", termo: "", recentes: [] })
    expect(navegar).toHaveBeenLastCalledWith("/busca")
    const chamadas = navegar.mock.calls.length
    vi.advanceTimersByTime(ESPERA_DA_BUSCA_MS * 2)
    expect(navegar).toHaveBeenCalledTimes(chamadas)
  })

  it("Enter cancela o temporizador, busca na hora e grava o recente uma vez", () => {
    vi.useFakeTimers()
    const { fluxo, navegar, local } = montarFluxo()

    fluxo.digitar("berço")
    fluxo.enter()
    expect(navegar).toHaveBeenCalledTimes(1)
    expect(navegar).toHaveBeenCalledWith("/busca?q=ber%C3%A7o")
    expect(fluxo.obterEstado().termo).toBe("berço")
    expect(fluxo.obterEstado().recentes).toEqual(["berço"])
    expect(lerRecentes(local, "conta-a")).toEqual(["berço"])

    vi.advanceTimersByTime(ESPERA_DA_BUSCA_MS * 2)
    expect(navegar).toHaveBeenCalledTimes(1)
  })

  it("grava recente só no Enter, no toque de recente e ao abrir resultado", () => {
    vi.useFakeTimers()
    const { fluxo, local } = montarFluxo()

    fluxo.digitar("berço")
    vi.advanceTimersByTime(ESPERA_DA_BUSCA_MS)
    expect(fluxo.obterEstado().recentes).toEqual([])

    const destino = vi.fn()
    fluxo.abrirResultado(destino)
    expect(destino).toHaveBeenCalledTimes(1)
    expect(fluxo.obterEstado().recentes).toEqual(["berço"])

    fluxo.digitar("sofá")
    vi.advanceTimersByTime(ESPERA_DA_BUSCA_MS)
    expect(fluxo.obterEstado().recentes).toEqual(["berço"])

    fluxo.digitar("")
    fluxo.abrirResultado(vi.fn())
    // Limpar tira o termo da tela: abrir depois não grava o termo antigo.
    expect(fluxo.obterEstado().recentes).toEqual(["berço"])

    fluxo.abrirRecente("berço")
    expect(fluxo.obterEstado().termo).toBe("berço")
    expect(fluxo.obterEstado().recentes).toEqual(["berço"])

    fluxo.enter()
    expect(lerRecentes(local, "conta-a")).toEqual(["berço"])
  })

  it("navegação externa cancela a espera; a própria navegação preserva o texto digitado", () => {
    vi.useFakeTimers()
    const { fluxo, navegar } = montarFluxo()

    fluxo.digitar("  berço ")
    vi.advanceTimersByTime(ESPERA_DA_BUSCA_MS)
    expect(navegar).toHaveBeenCalledWith("/busca?q=ber%C3%A7o")

    fluxo.sincronizarUrl("berço")
    expect(fluxo.obterEstado().texto).toBe("  berço ")

    fluxo.digitar("sofá")
    fluxo.sincronizarUrl("42")
    expect(fluxo.obterEstado()).toMatchObject({ texto: "42", termo: "42" })
    const chamadas = navegar.mock.calls.length
    vi.advanceTimersByTime(ESPERA_DA_BUSCA_MS * 2)
    expect(navegar).toHaveBeenCalledTimes(chamadas)
  })

  it("eco de uma URL antiga preserva a espera do texto digitado depois", () => {
    vi.useFakeTimers()
    const { fluxo, navegar } = montarFluxo()

    fluxo.digitar("ber")
    vi.advanceTimersByTime(ESPERA_DA_BUSCA_MS)
    expect(navegar).toHaveBeenLastCalledWith("/busca?q=ber")

    fluxo.digitar("berc")
    fluxo.sincronizarUrl("ber")
    expect(fluxo.obterEstado()).toMatchObject({ texto: "berc", termo: "ber" })
    vi.advanceTimersByTime(ESPERA_DA_BUSCA_MS)

    expect(navegar).toHaveBeenLastCalledWith("/busca?q=berc")
    expect(fluxo.obterEstado()).toMatchObject({ texto: "berc", termo: "berc" })
  })

  it("deriva os recentes do escopo atual sem quadro com dado da conta anterior", () => {
    const local = armazenamento()
    registrarRecente("berço", local, "conta-a")
    registrarRecente("sofá", local, "conta-b")
    const { fluxo, trocarEscopo } = montarFluxo("", local)

    expect(fluxo.obterEstado().recentes).toEqual(["berço"])
    trocarEscopo("conta-b")
    expect(fluxo.obterEstado().recentes).toEqual(["sofá"])
    trocarEscopo("conta-a")
    expect(fluxo.obterEstado().recentes).toEqual(["berço"])
  })

  it("apagar e limpar recentes mexem só na lista da conta atual", () => {
    const local = armazenamento()
    registrarRecente("berço", local, "conta-a")
    registrarRecente("sofá", local, "conta-a")
    registrarRecente("mesa", local, "conta-b")
    const { fluxo } = montarFluxo("", local)

    expect(fluxo.apagarRecente("berço")).toEqual(["sofá"])
    expect(fluxo.obterEstado().recentes).toEqual(["sofá"])
    expect(lerRecentes(local, "conta-b")).toEqual(["mesa"])

    fluxo.limparRecentes()
    expect(fluxo.obterEstado().recentes).toEqual([])
    expect(lerRecentes(local, "conta-a")).toEqual([])
    expect(lerRecentes(local, "conta-b")).toEqual(["mesa"])
  })
})

describe("foco depois de apagar recente", () => {
  it("vai ao próximo botão enquanto houver, e ao campo quando a lista acaba", () => {
    // Lista de 3: apagar a primeira ou a do meio -> fica um próximo na mesma posição.
    expect(focoAposApagar(0, 3)).toBe("proximo")
    expect(focoAposApagar(1, 3)).toBe("proximo")
    // Apagar a última -> campo.
    expect(focoAposApagar(2, 3)).toBe("campo")
    // Limpar a seção toda (total 1) -> campo.
    expect(focoAposApagar(0, 1)).toBe("campo")
    expect(focoAposApagar(-1, 3)).toBe("campo")
  })
})
