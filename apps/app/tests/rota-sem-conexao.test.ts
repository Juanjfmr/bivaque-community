import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  componenteDaRota,
  decidirFalhaDaRota,
  ErroSemConexao,
  ehFalhaDeModulo,
} from "@/src/navegacao/preguicoso"
import { ErroDaTela } from "@/src/telas/ErroDaTela"

const FALHA_DE_MODULO = new TypeError(
  "Failed to fetch dynamically imported module: https://exemplo.invalid/assets/Guia-abc.js",
)

function armazenamento(inicial: Record<string, string> = {}): Storage {
  const dados = new Map(Object.entries(inicial))
  return {
    get length() {
      return dados.size
    },
    clear: () => dados.clear(),
    getItem: (chave) => dados.get(chave) ?? null,
    key: (indice) => [...dados.keys()][indice] ?? null,
    removeItem: (chave) => {
      dados.delete(chave)
    },
    setItem: (chave, valor) => {
      dados.set(chave, valor)
    },
  }
}

type ModuloDeTeste = { Tela: () => null }

function componenteQueFalha(erro: unknown) {
  const importar = vi.fn((): Promise<ModuloDeTeste> => Promise.reject(erro))
  return { importar, componente: componenteDaRota(importar, "Tela") }
}

function executarComponente(componente: ReturnType<typeof componenteDaRota>) {
  try {
    componente({})
  } catch (erro) {
    return erro
  }
  return null
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("falha ao carregar o pedaço de uma rota", () => {
  it("com internet, pedaço antigo sumido recarrega o documento uma vez como antes", async () => {
    vi.stubGlobal("navigator", { onLine: true })
    const reload = vi.fn()
    const sessao = armazenamento()
    vi.stubGlobal("sessionStorage", sessao)
    vi.stubGlobal("window", { location: { reload } })
    const { componente } = componenteQueFalha(FALHA_DE_MODULO)
    await componente.preload?.()

    const lancado = executarComponente(componente)
    expect(lancado).toBeInstanceOf(Promise)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(sessao.getItem(`tanstack_router_reload:${FALHA_DE_MODULO.message}`)).toBe("1")
  })

  it("sem internet, a falha não recarrega e cai em Sem conexão dentro do app", async () => {
    vi.stubGlobal("navigator", { onLine: false })
    const reload = vi.fn()
    const sessao = armazenamento()
    vi.stubGlobal("sessionStorage", sessao)
    vi.stubGlobal("window", { location: { reload } })
    const { componente } = componenteQueFalha(FALHA_DE_MODULO)
    await componente.preload?.()

    const lancado = executarComponente(componente)
    expect(lancado).toBeInstanceOf(ErroSemConexao)
    expect((lancado as Error).message).toBe("Sem conexão")
    expect(reload).not.toHaveBeenCalled()
    expect(sessao.length).toBe(0)

    const html = renderToStaticMarkup(
      createElement(ErroDaTela, { error: lancado as Error, reset: () => {} }),
    )
    expect(html).toContain("Sem conexão")
    expect(html).toContain("Tentar de novo")
    expect(html).not.toContain("Não carregou")
  })

  it("se a recarga já foi tentada, mostra o erro sem entrar em laço", async () => {
    vi.stubGlobal("navigator", { onLine: true })
    const reload = vi.fn()
    const chave = `tanstack_router_reload:${FALHA_DE_MODULO.message}`
    vi.stubGlobal("sessionStorage", armazenamento({ [chave]: "1" }))
    vi.stubGlobal("window", { location: { reload } })
    const { componente } = componenteQueFalha(FALHA_DE_MODULO)
    await componente.preload?.()

    const lancado = executarComponente(componente)
    expect(lancado).toBe(FALHA_DE_MODULO)
    expect(reload).not.toHaveBeenCalled()
    const html = renderToStaticMarkup(
      createElement(ErroDaTela, { error: lancado as Error, reset: () => {} }),
    )
    expect(html).toContain("Não carregou")
    expect(html).toContain("Tentar de novo")
  })

  it("erro que não é de pedaço não recarrega", async () => {
    vi.stubGlobal("navigator", { onLine: true })
    const reload = vi.fn()
    vi.stubGlobal("sessionStorage", armazenamento())
    vi.stubGlobal("window", { location: { reload } })
    const erro = new Error("quebrou na tela")
    const { componente } = componenteQueFalha(erro)
    await componente.preload?.()

    expect(executarComponente(componente)).toBe(erro)
    expect(reload).not.toHaveBeenCalled()
  })

  it("a decisão distingue sem conexão, recarga única e erro comum", () => {
    expect(decidirFalhaDaRota(FALHA_DE_MODULO, false, false)).toBe("sem-conexao")
    expect(decidirFalhaDaRota(FALHA_DE_MODULO, true, false)).toBe("recarregar")
    expect(decidirFalhaDaRota(FALHA_DE_MODULO, true, true)).toBe("erro")
    expect(decidirFalhaDaRota(new Error("x"), true, false)).toBe("erro")
    expect(ehFalhaDeModulo(FALHA_DE_MODULO)).toBe(true)
    expect(ehFalhaDeModulo(new Error("x"))).toBe(false)
  })
})
