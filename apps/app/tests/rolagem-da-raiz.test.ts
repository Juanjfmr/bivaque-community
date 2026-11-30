import { describe, expect, it } from "vitest"

import {
  type ArmazemDaRolagem,
  chaveDaRolagemDaRaiz,
  guardarRolagemDaRaiz,
  lerRolagemDaRaiz,
  posicaoAoEntrar,
  primeiraVisitaDaEntrada,
  RAIZES_COM_ROLAGEM_GUARDADA,
} from "@/src/casca/rolagem-da-raiz"

// V1-001: a posição de rolagem de cada lista de Início, Comunidade e Mercado fica na
// sessão. Regra pura: o armazenamento entra por parâmetro, então o teste usa um mapa.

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

describe("chave da rolagem: cidade, raiz e lista", () => {
  it("segue o padrão bivaque:rolagem:<cidade>:<raiz>:<lista>, com a cidade normalizada", () => {
    expect(chaveDaRolagemDaRaiz("  Manaus ", "mercado", "imoveis:{}")).toBe(
      "bivaque:rolagem:manaus:mercado:imoveis:{}",
    )
  })

  it("separa a mesma raiz por lista: Desapegos e Imóveis não dividem posição", () => {
    const desapegos = chaveDaRolagemDaRaiz("Manaus", "mercado", "desapegos:{}")
    const imoveis = chaveDaRolagemDaRaiz("Manaus", "mercado", "imoveis:{}")
    expect(desapegos).not.toBe(imoveis)
  })

  it("separa a mesma lista por cidade (sem vazar entre cidades)", () => {
    expect(chaveDaRolagemDaRaiz("Manaus", "inicio", "principal")).not.toBe(
      chaveDaRolagemDaRaiz("Parintins", "inicio", "principal"),
    )
  })

  it("sem cidade conhecida não há chave: nada se inventa", () => {
    expect(chaveDaRolagemDaRaiz("", "inicio", "principal")).toBeNull()
    expect(chaveDaRolagemDaRaiz("   ", "inicio", "principal")).toBeNull()
  })

  it("as raízes com rolagem guardada são Início, Comunidade e Mercado", () => {
    expect([...RAIZES_COM_ROLAGEM_GUARDADA]).toEqual(["inicio", "comunidade", "mercado"])
  })
})

describe("guardar e ler a rolagem da lista", () => {
  // Chaves literais: o formato já é conferido no bloco da chave acima.
  const chaveDesapegos = "bivaque:rolagem:manaus:mercado:desapegos:{}"
  const chaveImoveis = "bivaque:rolagem:manaus:mercado:imoveis:{}"

  it("devolve a posição guardada da mesma lista", () => {
    const armazem = armazemDeMapa()
    guardarRolagemDaRaiz(armazem, chaveImoveis, 420)
    expect(lerRolagemDaRaiz(armazem, chaveImoveis)).toBe(420)
  })

  it("não vaza a posição de uma lista para outra da mesma raiz (negativo)", () => {
    const armazem = armazemDeMapa()
    guardarRolagemDaRaiz(armazem, chaveImoveis, 900)
    expect(lerRolagemDaRaiz(armazem, chaveDesapegos)).toBe(0)
  })

  it("arredonda a posição fracionária, que o layout às vezes devolve", () => {
    const armazem = armazemDeMapa()
    guardarRolagemDaRaiz(armazem, chaveDesapegos, 128.6)
    expect(lerRolagemDaRaiz(armazem, chaveDesapegos)).toBe(129)
  })

  it("não sobrescreve a posição válida com um valor que não é posição", () => {
    const armazem = armazemDeMapa()
    guardarRolagemDaRaiz(armazem, chaveDesapegos, 250)
    guardarRolagemDaRaiz(armazem, chaveDesapegos, -40)
    guardarRolagemDaRaiz(armazem, chaveDesapegos, Number.NaN)
    guardarRolagemDaRaiz(armazem, chaveDesapegos, Number.POSITIVE_INFINITY)
    expect(lerRolagemDaRaiz(armazem, chaveDesapegos)).toBe(250)
  })

  it("lê zero para valor corrompido, vazio ou negativo guardado por engano", () => {
    const armazem = armazemDeMapa()
    for (const valor of ["abc", "", "   ", "-5", "NaN", "Infinity"]) {
      armazem.dados.set(chaveDesapegos, valor)
      expect(lerRolagemDaRaiz(armazem, chaveDesapegos), valor).toBe(0)
    }
  })

  it("sem chave (cidade desconhecida) não guarda nem lê nada", () => {
    const armazem = armazemDeMapa()
    guardarRolagemDaRaiz(armazem, null, 300)
    expect(armazem.dados.size).toBe(0)
    expect(lerRolagemDaRaiz(armazem, null)).toBe(0)
  })

  it("sem armazenamento disponível, nada quebra e a rolagem volta ao topo", () => {
    expect(() => guardarRolagemDaRaiz(undefined, chaveDesapegos, 200)).not.toThrow()
    expect(lerRolagemDaRaiz(undefined, chaveDesapegos)).toBe(0)
  })

  it("armazenamento que lança (cheio ou bloqueado) não derruba a tela", () => {
    const armazem = armazemQuebrado()
    expect(() => guardarRolagemDaRaiz(armazem, chaveDesapegos, 90)).not.toThrow()
    expect(lerRolagemDaRaiz(armazem, chaveDesapegos)).toBe(0)
  })
})

describe("posição ao entrar na lista", () => {
  it("usa a posição da entrada do histórico quando ela existe (voltar e avançar)", () => {
    expect(posicaoAoEntrar(700, 120)).toBe(700)
  })

  it("entrada nova, sem posição na entrada: usa a guardada da sessão", () => {
    expect(posicaoAoEntrar(0, 120)).toBe(120)
  })

  it("entrada revisitada no topo (rolagem 0) fica no topo, mesmo com posição na sessão", () => {
    // O hook passa 0 como guardada para uma entrada revisitada: o resultado é o topo.
    expect(posicaoAoEntrar(0, 0)).toBe(0)
  })
})

describe("primeira visita de uma entrada", () => {
  it("a entrada nova é registrada e conta como nova uma vez", () => {
    const vistas = new Set<string>()
    expect(primeiraVisitaDaEntrada(vistas, "entrada-a")).toBe(true)
    expect(primeiraVisitaDaEntrada(vistas, "entrada-a")).toBe(false)
  })

  it("entradas diferentes não se confundem (negativo)", () => {
    const vistas = new Set<string>()
    primeiraVisitaDaEntrada(vistas, "entrada-a")
    expect(primeiraVisitaDaEntrada(vistas, "entrada-b")).toBe(true)
  })
})
