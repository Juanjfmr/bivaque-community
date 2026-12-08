import { beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => ({
  // biome-ignore lint/suspicious/noExplicitAny: estados heterog?neos dos hooks simulados
  slots: [] as any[],
  indice: 0,
  efeitos: [] as (() => void)[],
  sujo: false,
  irPara: vi.fn(),
  membro: false,
  autenticado: false,
  etapaServidor: "inicio",
  salvar: vi.fn(),
}))

vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>()
  const depsIguais = (a: unknown[] | undefined, b: unknown[] | undefined) =>
    a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
  return {
    ...react,
    // biome-ignore lint/suspicious/noExplicitAny: simula o hook gen?rico
    useState: (inicial: any) => {
      const i = h.indice++
      if (!(i in h.slots)) h.slots[i] = typeof inicial === "function" ? inicial() : inicial
      return [
        h.slots[i],
        // biome-ignore lint/suspicious/noExplicitAny: recebe estados de tipos diferentes
        (valor: any) => {
          h.slots[i] = typeof valor === "function" ? valor(h.slots[i]) : valor
          h.sujo = true
        },
      ]
    },
    useRef: (valor: unknown) => {
      const i = h.indice++
      h.slots[i] ??= { current: valor }
      return h.slots[i]
    },
    useMemo: (fn: () => unknown, deps: unknown[]) => {
      const i = h.indice++
      if (!h.slots[i] || !depsIguais(h.slots[i].deps, deps)) h.slots[i] = { deps, valor: fn() }
      return h.slots[i].valor
    },
    useCallback: (fn: unknown, deps: unknown[]) => {
      const i = h.indice++
      if (!h.slots[i] || !depsIguais(h.slots[i].deps, deps)) h.slots[i] = { deps, valor: fn }
      return h.slots[i].valor
    },
    useEffect: (fn: () => undefined | (() => void), deps?: unknown[]) => {
      const i = h.indice++
      if (!h.slots[i] || !depsIguais(h.slots[i].deps, deps)) {
        const anterior = h.slots[i]
        h.slots[i] = { deps }
        h.efeitos.push(() => {
          anterior?.limpar?.()
          h.slots[i].limpar = fn()
        })
      }
    },
  }
})
vi.mock("@/lib/navegacao/react", () => ({ useNavegacao: () => navegacao }))
vi.mock("@tanstack/react-router", () => ({ useRouter: () => roteador }))
vi.mock("@/src/entrada/servidor", async (original) => ({
  ...(await original<typeof import("@/src/entrada/servidor")>()),
  lerProgresso: vi.fn(async () => ({
    autenticado: h.autenticado,
    progresso: { versao: 3, etapa: h.etapaServidor, estado: {} },
  })),
  lerVerificacao: vi.fn(async () => ({ status: null, membroDaCidade: h.membro })),
  verificarCodigo: vi.fn(async () => {
    h.autenticado = true
    return { estado: "autenticado" }
  }),
  salvarProgresso: h.salvar,
}))
const navegacao = { irPara: h.irPara }
const roteador = { state: { location: { state: {} } }, history: { push: vi.fn() } }

import { TelaDeEntrada } from "@/src/entrada/TelaDeEntrada"

async function renderizar() {
  // biome-ignore lint/suspicious/noExplicitAny: ?rvore retornada pelo componente simulado
  let arvore: any
  for (let rodada = 0; rodada < 20; rodada++) {
    h.sujo = false
    h.indice = 0
    arvore = TelaDeEntrada()
    const efeitos = h.efeitos.splice(0)
    for (const efeito of efeitos) efeito()
    await new Promise((resolve) => setTimeout(resolve, 0))
    if (!h.sujo && h.efeitos.length === 0) return arvore
  }
  throw new Error("Renderização não estabilizou")
}

// biome-ignore lint/suspicious/noExplicitAny: navega a ?rvore React sem DOM
function dados(arvore: any) {
  const servidor = arvore.props.servidor
  const div = arvore.props.children.props.children
  const tela = div.props.children[1].props.children
  return { servidor, etapa: div.props["data-etapa"], tela }
}

beforeEach(() => {
  h.slots = []
  h.indice = 0
  h.efeitos = []
  h.sujo = false
  h.membro = false
  h.autenticado = false
  h.etapaServidor = "inicio"
  h.irPara.mockReset()
  h.salvar.mockReset().mockResolvedValue(undefined)
  vi.stubGlobal("window", {
    location: { search: "", pathname: "/app/entrar" },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  })
})

describe("entrada após o código", () => {
  it("leva membro verificado ao início sem salvar rascunho", async () => {
    h.membro = true
    const inicial = dados(await renderizar())
    expect(await inicial.servidor.verificarCodigo("123456")).toEqual({ estado: "membro" })
    const final = dados(await renderizar())
    expect(final.etapa).toBe("inicio")
    expect(h.irPara).toHaveBeenCalledWith("inicio")
    await new Promise((resolve) => setTimeout(resolve, 550))
    expect(h.salvar).not.toHaveBeenCalled()
  })

  it("preserva grupos retornado pelo servidor apos provisionamento", async () => {
    h.autenticado = true
    h.membro = true
    h.etapaServidor = "grupos"
    const retomada = dados(await renderizar())
    expect(retomada.etapa).toBe("grupos")
    expect(h.irPara).not.toHaveBeenCalled()
    await new Promise((resolve) => setTimeout(resolve, 550))
    expect(h.salvar).not.toHaveBeenCalled()
  })

  it("mantém conta nova nas etapas obrigatórias", async () => {
    const inicial = dados(await renderizar())
    expect(await inicial.servidor.verificarCodigo("123456")).toEqual({ estado: "autenticado" })
    const conta = dados(await renderizar())
    conta.tela.props.concluir()
    const vinculo = dados(await renderizar())
    expect(vinculo.etapa).toBe("vinculo")
    expect(h.irPara).not.toHaveBeenCalled()
  })
})
