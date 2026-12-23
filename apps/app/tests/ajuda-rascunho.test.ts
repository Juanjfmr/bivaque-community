import { QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  apagarRascunhoDeAjuda,
  armazenamentoDeAjuda,
  guardarRascunhoDeAjuda,
  lerRascunhoDeAjuda,
  limparMemoriaDeAjuda,
  limparRascunhosDeAjudaOrfaos,
  mudarRascunhoDeAjuda,
  RASCUNHO_DE_AJUDA_VAZIO,
} from "@/src/ajuda/rascunho"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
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

  it("sem conta o rascunho fica só em memória e não grava nada no aparelho", () => {
    const local = armazenamento()
    vi.stubGlobal("window", { localStorage: local })
    const sorteado = "escopo-sorteado"
    const memoria = armazenamentoDeAjuda(false)
    guardarRascunhoDeAjuda(
      sorteado,
      { assunto: "entrar", texto: "Sem conta.", chave: "chave-1" },
      memoria,
    )
    expect(lerRascunhoDeAjuda(sorteado, memoria)).toEqual({
      assunto: "entrar",
      texto: "Sem conta.",
      chave: "chave-1",
    })
    // Negativo: o aparelho fica intacto e o escopo sorteado antigo não deixa chave no localStorage.
    expect(local.length).toBe(0)
    expect(lerRascunhoDeAjuda(sorteado, local)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
    // Entrar numa conta (ou recomeçar com o aparelho) apaga o que era só da memória.
    armazenamentoDeAjuda(true, local)
    limparMemoriaDeAjuda()
    expect(lerRascunhoDeAjuda(sorteado, memoria)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
  })

  it("sair da conta também apaga o rascunho que estava só em memória", () => {
    const local = armazenamento()
    vi.stubGlobal("window", { localStorage: local })
    const memoria = armazenamentoDeAjuda(false)
    guardarRascunhoDeAjuda(
      "escopo-sorteado",
      { assunto: "outro", texto: "Texto sem conta.", chave: null },
      memoria,
    )
    limparContaNoAparelho(CONTA_A, new QueryClient() as never)
    expect(lerRascunhoDeAjuda("escopo-sorteado", memoria)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
  })

  it("entrar numa conta apaga o rascunho sem conta e as chaves órfãs do aparelho", () => {
    const local = armazenamento()
    vi.stubGlobal("window", { localStorage: local })
    const memoria = armazenamentoDeAjuda(false)
    guardarRascunhoDeAjuda(
      "escopo-sorteado",
      { assunto: "entrar", texto: "Sem conta.", chave: null },
      memoria,
    )
    local.setItem("bivaque:ajuda:escopo-sorteado", JSON.stringify({ texto: "Órfão." }))
    guardarRascunhoDeAjuda(
      CONTA_A,
      { assunto: "defeito", texto: "Da conta A.", chave: null },
      local,
    )
    guardarRascunhoDeAjuda(CONTA_B, { assunto: "conta", texto: "Da conta B.", chave: null }, local)
    expect(fixarEscopoDaConta(CONTA_A)).toBe(CONTA_A)
    expect(lerRascunhoDeAjuda("escopo-sorteado", memoria)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
    expect(lerRascunhoDeAjuda(CONTA_A, local).texto).toBe("Da conta A.")
    expect(lerRascunhoDeAjuda(CONTA_B, local)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
    expect(local.getItem("bivaque:ajuda:escopo-sorteado")).toBeNull()
  })

  it("remove chaves bivaque:ajuda:* órfãs e preserva a da conta atual e as alheias", () => {
    const local = armazenamento()
    guardarRascunhoDeAjuda(
      CONTA_A,
      { assunto: "defeito", texto: "Da conta A.", chave: null },
      local,
    )
    guardarRascunhoDeAjuda(CONTA_B, { assunto: "conta", texto: "Da conta B.", chave: null }, local)
    local.setItem("bivaque:ajuda:escopo-sorteado-antigo", JSON.stringify({ texto: "ó" }))
    local.setItem("bivaque:outra:coisa", "fica")
    limparRascunhosDeAjudaOrfaos(CONTA_A, local)
    expect(lerRascunhoDeAjuda(CONTA_A, local).texto).toBe("Da conta A.")
    expect(lerRascunhoDeAjuda(CONTA_B, local)).toEqual(RASCUNHO_DE_AJUDA_VAZIO)
    expect(local.getItem("bivaque:ajuda:escopo-sorteado-antigo")).toBeNull()
    expect(local.getItem("bivaque:outra:coisa")).toBe("fica")
    // Sem conta atual, todas as chaves da Ajuda saem.
    limparRascunhosDeAjudaOrfaos(null, local)
    expect(local.getItem(`bivaque:ajuda:${CONTA_A}`)).toBeNull()
    expect(local.getItem("bivaque:outra:coisa")).toBe("fica")
  })
})
