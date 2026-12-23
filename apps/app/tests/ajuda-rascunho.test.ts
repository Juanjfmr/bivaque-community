import { QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  apagarRascunhoDeAjuda,
  guardarRascunhoDeAjuda,
  lerRascunhoDeAjuda,
  mudarRascunhoDeAjuda,
  RASCUNHO_DE_AJUDA_VAZIO,
} from "@/src/ajuda/rascunho"
import { limparContaNoAparelho } from "@/src/sessao/sair"

const CONTA_A = "a".repeat(32)
const CONTA_B = "b".repeat(32)

function armazenamento(): Storage {
  const dados = new Map<string, string>()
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

afterEach(() => vi.unstubAllGlobals())

describe("rascunho da Ajuda por conta", () => {
  it("guarda assunto, texto e chave da mesma conta, sem vazar para outra", () => {
    const local = armazenamento()
    guardarRascunhoDeAjuda(
      CONTA_A,
      {
        assunto: "defeito",
        texto: "O botão não abre.",
        chave: "11111111-1111-4111-8111-111111111111",
      },
      local,
    )
    expect(lerRascunhoDeAjuda(CONTA_A, local)).toEqual({
      assunto: "defeito",
      texto: "O botão não abre.",
      chave: "11111111-1111-4111-8111-111111111111",
    })
    expect(lerRascunhoDeAjuda(CONTA_B, local)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
  })

  it("o contato nunca é persistido, mesmo se tentar entrar junto", () => {
    const local = armazenamento()
    guardarRascunhoDeAjuda(
      CONTA_A,
      {
        assunto: "entrar",
        texto: "Não consigo entrar.",
        chave: null,
        contato: "(52) 99822-4725",
      } as never,
      local,
    )
    const salvo = local.getItem(`bivaque:ajuda:${CONTA_A}`) ?? ""
    expect(salvo).not.toContain("99822")
    expect(JSON.parse(salvo)).toEqual({
      assunto: "entrar",
      texto: "Não consigo entrar.",
      chave: null,
    })
  })

  it("alterar o conteúdo descarta a chave; assunto inválido e lixo viram vazio", () => {
    const atual = { assunto: "defeito" as const, texto: "Texto anterior.", chave: "chave-1" }
    expect(mudarRascunhoDeAjuda(atual, { texto: "Texto novo." })).toEqual({
      assunto: "defeito",
      texto: "Texto novo.",
      chave: null,
    })
    const local = armazenamento()
    local.setItem(`bivaque:ajuda:${CONTA_A}`, "{quebrado")
    expect(lerRascunhoDeAjuda(CONTA_A, local)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
    local.setItem(`bivaque:ajuda:${CONTA_A}`, JSON.stringify({ assunto: "inventado", texto: "oi" }))
    expect(lerRascunhoDeAjuda(CONTA_A, local)).toEqual({
      assunto: "",
      texto: "oi",
      chave: null,
    })
    expect(lerRascunhoDeAjuda(CONTA_A, null)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
  })

  it("campos vazios apagam o rascunho; apagar com o enviado só apaga o mesmo texto", () => {
    const local = armazenamento()
    guardarRascunhoDeAjuda(
      CONTA_A,
      { assunto: "defeito", texto: "Texto original.", chave: null },
      local,
    )
    apagarRascunhoDeAjuda(CONTA_A, local, { assunto: "defeito", texto: "Texto novo." })
    expect(lerRascunhoDeAjuda(CONTA_A, local).texto).toBe("Texto original.")
    apagarRascunhoDeAjuda(CONTA_A, local, { assunto: "defeito", texto: "Texto original." })
    expect(lerRascunhoDeAjuda(CONTA_A, local)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
    guardarRascunhoDeAjuda(CONTA_A, { assunto: "", texto: "  ", chave: null }, local)
    expect(local.getItem(`bivaque:ajuda:${CONTA_A}`)).toBeNull()
  })

  it("sair da conta apaga o rascunho da Ajuda daquela conta e preserva o da outra", () => {
    const local = armazenamento()
    vi.stubGlobal("window", { localStorage: local })
    guardarRascunhoDeAjuda(
      CONTA_A,
      { assunto: "defeito", texto: "Da conta A.", chave: null },
      local,
    )
    guardarRascunhoDeAjuda(CONTA_B, { assunto: "conta", texto: "Da conta B.", chave: null }, local)
    limparContaNoAparelho(CONTA_A, new QueryClient() as never)
    expect(lerRascunhoDeAjuda(CONTA_A, local)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
    expect(lerRascunhoDeAjuda(CONTA_B, local).texto).toBe("Da conta B.")
  })
})
