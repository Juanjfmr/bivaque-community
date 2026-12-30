import { isValidElement } from "react"
import { expect, it, vi } from "vitest"
import { progressoDoServidor } from "../src/entrada/estado"
import type { Sessao } from "../src/sessao/sessao"
import { PassoDaEntrada } from "../src/telas/Entrar"
import { EntradaAutenticada } from "../src/telas/entrada/EntradaAutenticada"

const sessao = vi.hoisted(() => ({ data: undefined as Sessao | undefined }))
vi.mock("@tanstack/react-query", async (original) => ({
  ...(await original<typeof import("@tanstack/react-query")>()),
  useQueryClient: vi.fn(),
}))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useLocation: () => ({ pathname: "/entrar", search: {} }),
  useNavigate: vi.fn(),
}))
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useEffect: vi.fn(),
  useRef: (inicial: unknown) => ({ current: inicial }),
  useState: (inicial: unknown) => [inicial, vi.fn()],
}))
vi.mock("@/src/sessao/rede", () => ({ useConectado: () => true }))
vi.mock("@/src/sessao/useSessao", () => ({
  useSessao: () => sessao,
  falhaDaSessaoSemDado: () => false,
}))

it("mantém a identidade do formulário ao reler a mesma conta e remonta ao trocar de escopo", () => {
  const chaveDoFormulario = (escopo: string) => {
    sessao.data = {
      estado: "entrada",
      escopo,
      nivel: 0,
      passo: "vinculo",
      progresso: progressoDoServidor({ autenticado: true }),
    }
    const formulario = PassoDaEntrada()
    expect(isValidElement(formulario)).toBe(true)
    expect(formulario?.type).toBe(EntradaAutenticada)
    return formulario?.key
  }

  expect(chaveDoFormulario("conta-a")).toBe("conta-a")
  expect(chaveDoFormulario("conta-a")).toBe("conta-a")
  expect(chaveDoFormulario("conta-b")).toBe("conta-b")
})
