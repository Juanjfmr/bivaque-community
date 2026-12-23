import { QueryClient, QueryObserver } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"

const plataforma = vi.hoisted(() => ({ nativa: true }))
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => plataforma.nativa },
}))
const nativo = vi.hoisted(() => ({ sairNativo: vi.fn() }))
vi.mock("@/lib/nativo/sair", () => ({ sairNativo: nativo.sairNativo }))

import { CHAVE_DA_SESSAO, escopoDaConta, fixarEscopoDaConta } from "@/src/sessao/cache"
import { sairDaContaNoApp } from "@/src/sessao/sair"

const CONTA = "a".repeat(32)

function armazenamento(): Storage {
  const dados = new Map<string, string>()
  return {
    get length() {
      return dados.size
    },
    clear: () => dados.clear(),
    getItem: (chave: string) => dados.get(chave) ?? null,
    key: (indice: number) => [...dados.keys()][indice] ?? null,
    removeItem: (chave: string) => dados.delete(chave),
    setItem: (chave: string, valor: string) => dados.set(chave, valor),
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("sair no aparelho", () => {
  it("usa sairNativo, sem o POST da web, e avisa as outras partes do app", async () => {
    plataforma.nativa = true
    nativo.sairNativo.mockReset()
    const buscar = vi.fn()
    vi.stubGlobal("fetch", buscar)
    const mensagens: unknown[] = []
    class CanalFalso {
      postMessage(mensagem: unknown) {
        mensagens.push(mensagem)
      }
      addEventListener() {}
      removeEventListener() {}
    }
    const janela = Object.assign(new EventTarget(), {
      BroadcastChannel: CanalFalso,
      localStorage: armazenamento(),
    })
    vi.stubGlobal("window", janela)
    fixarEscopoDaConta(CONTA)
    const cliente = new QueryClient()
    cliente.setQueryData(["voce", CONTA, "perfil"], { nome: "Ana" })
    const lerSessao = vi.fn(async () => "visitante")
    cliente.setQueryData(CHAVE_DA_SESSAO, "conta")
    const observador = new QueryObserver<string>(cliente, {
      queryKey: CHAVE_DA_SESSAO,
      queryFn: lerSessao,
      staleTime: Number.POSITIVE_INFINITY,
    })
    const parar = observador.subscribe(() => {})

    await sairDaContaNoApp(cliente)

    expect(nativo.sairNativo).toHaveBeenCalledTimes(1)
    expect(buscar).not.toHaveBeenCalled()
    expect(cliente.getQueryData(["voce", CONTA, "perfil"])).toBeUndefined()
    expect(mensagens).toContainEqual({ tipo: "saida", escopo: CONTA })
    expect(escopoDaConta()).not.toBe(CONTA)
    // A tela montada precisa ver a sessão nova, sem recarregar.
    await vi.waitFor(() => expect(observador.getCurrentResult().data).toBe("visitante"))
    parar()
  })
})
