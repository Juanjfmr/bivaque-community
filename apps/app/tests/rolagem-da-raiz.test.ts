import { describe, expect, it } from "vitest"

import {
  type ArmazemDaRolagem,
  chaveDaRolagemDaRaiz,
  ehRaizComRolagemGuardada,
  guardarRolagemDaRaiz,
  lerRolagemDaRaiz,
  posicaoAoEntrar,
} from "@/src/casca/rolagem-da-raiz"

// V1-001: a posição de rolagem de Início, Comunidade e Mercado fica na sessão, por
// raiz. Regra pura: o armazenamento entra por parâmetro, então o teste usa um mapa.

function armazemDeMapa(): ArmazemDaRolagem & { readonly dados: Map<string, string> } {
  const dados = new Map<string, string>()
  return {
    dados,
    getItem: (chave) => dados.get(chave) ?? null,
    setItem: (chave, valor) => {
      dados.set(chave, valor)
    },
  }
}

function armazemQuebrado(): ArmazemDaRolagem {
  const falha = () => {
    throw new Error("sessionStorage bloqueado")
  }
  return { getItem: falha, setItem: falha }
}

describe("chave da rolagem por raiz", () => {
  it("separa uma chave por raiz, sem colisão entre Início, Comunidade e Mercado", () => {
    const chaves = [
      chaveDaRolagemDaRaiz("inicio"),
      chaveDaRolagemDaRaiz("comunidade"),
      chaveDaRolagemDaRaiz("mercado"),
    ]
    expect(new Set(chaves).size).toBe(3)
    expect(chaves).toEqual([
      "bivaque:rolagem:inicio",
      "bivaque:rolagem:comunidade",
      "bivaque:rolagem:mercado",
    ])
  })
})

describe("guardar e ler a rolagem da raiz", () => {
  it("devolve a posição guardada da mesma raiz", () => {
    const armazem = armazemDeMapa()
    guardarRolagemDaRaiz(armazem, "mercado", 420)
    expect(lerRolagemDaRaiz(armazem, "mercado")).toBe(420)
  })

  it("não vaza a posição de uma raiz para outra", () => {
    const armazem = armazemDeMapa()
    guardarRolagemDaRaiz(armazem, "inicio", 300)
    expect(lerRolagemDaRaiz(armazem, "comunidade")).toBe(0)
    expect(lerRolagemDaRaiz(armazem, "mercado")).toBe(0)
  })

  it("arredonda a posição fracionária, que o layout às vezes devolve", () => {
    const armazem = armazemDeMapa()
    guardarRolagemDaRaiz(armazem, "inicio", 128.6)
    expect(lerRolagemDaRaiz(armazem, "inicio")).toBe(129)
  })

  it("não sobrescreve a posição válida com um valor que não é posição", () => {
    const armazem = armazemDeMapa()
    guardarRolagemDaRaiz(armazem, "inicio", 250)
    guardarRolagemDaRaiz(armazem, "inicio", -40)
    guardarRolagemDaRaiz(armazem, "inicio", Number.NaN)
    guardarRolagemDaRaiz(armazem, "inicio", Number.POSITIVE_INFINITY)
    expect(lerRolagemDaRaiz(armazem, "inicio")).toBe(250)
  })

  it("lê zero para valor corrompido, vazio ou negativo guardado por engano", () => {
    const armazem = armazemDeMapa()
    for (const valor of ["abc", "", "   ", "-5", "NaN", "Infinity"]) {
      armazem.dados.set(chaveDaRolagemDaRaiz("comunidade"), valor)
      expect(lerRolagemDaRaiz(armazem, "comunidade"), valor).toBe(0)
    }
  })

  it("sem armazenamento disponível, nada quebra e a rolagem volta ao topo", () => {
    expect(() => guardarRolagemDaRaiz(undefined, "inicio", 200)).not.toThrow()
    expect(lerRolagemDaRaiz(undefined, "inicio")).toBe(0)
  })

  it("armazenamento que lança (cheio ou bloqueado) não derruba a tela", () => {
    const armazem = armazemQuebrado()
    expect(() => guardarRolagemDaRaiz(armazem, "mercado", 90)).not.toThrow()
    expect(lerRolagemDaRaiz(armazem, "mercado")).toBe(0)
  })
})

describe("posição ao entrar na raiz", () => {
  it("usa a posição da entrada do histórico quando ela existe (voltar e avançar)", () => {
    expect(posicaoAoEntrar(700, 120)).toBe(700)
  })

  it("sem posição na entrada, usa a guardada da sessão (aba ou recarga)", () => {
    expect(posicaoAoEntrar(0, 120)).toBe(120)
  })

  it("sem nenhuma das duas, fica no topo", () => {
    expect(posicaoAoEntrar(0, 0)).toBe(0)
  })
})

describe("quais telas guardam rolagem", () => {
  it("Início, Comunidade e Mercado são as raízes com rolagem guardada", () => {
    expect(ehRaizComRolagemGuardada("inicio")).toBe(true)
    expect(ehRaizComRolagemGuardada("comunidade")).toBe(true)
    expect(ehRaizComRolagemGuardada("mercado")).toBe(true)
  })

  it("detalhes e as demais telas não guardam (negativo)", () => {
    expect(ehRaizComRolagemGuardada("anuncio")).toBe(false)
    expect(ehRaizComRolagemGuardada("voce")).toBe(false)
    expect(ehRaizComRolagemGuardada("")).toBe(false)
  })
})
