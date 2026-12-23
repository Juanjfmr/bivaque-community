import { describe, expect, it } from "vitest"
import { type AcaoDoPasso, acaoAoEscolherPasso } from "@/src/mudanca/navegacao"

type Entrada = Readonly<{ href: string; estado: unknown }>

function aplicar(historico: Entrada[], acao: AcaoDoPasso): Entrada[] {
  if (acao.tipo === "voltar") return historico.slice(0, -1)
  const entrada = {
    href: acao.href,
    estado: acao.dentroDaMudanca ? { dentroDaMudanca: true } : null,
  }
  return acao.replace ? [...historico.slice(0, -1), entrada] : [...historico, entrada]
}

describe("navegação da Minha Mudança no computador", () => {
  it("abrir o primeiro passo empilha e trocar de passo substitui", () => {
    const abrir = acaoAoEscolherPasso("g1a", "", undefined, true)
    expect(abrir).toEqual({
      tipo: "navegar",
      href: "/mudanca?passo=g1a",
      replace: false,
      dentroDaMudanca: true,
    })
    const trocar = acaoAoEscolherPasso("g1b", "g1a", { dentroDaMudanca: true }, true)
    expect(trocar).toEqual({
      tipo: "navegar",
      href: "/mudanca?passo=g1b",
      replace: true,
      dentroDaMudanca: true,
    })
  })

  it("fechar usa o histórico quando o passo foi aberto de dentro e substitui no link direto", () => {
    expect(acaoAoEscolherPasso("", "g1b", { dentroDaMudanca: true }, true)).toEqual({
      tipo: "voltar",
    })
    expect(acaoAoEscolherPasso("", "g1a", undefined, true)).toEqual({
      tipo: "navegar",
      href: "/mudanca",
      replace: true,
      dentroDaMudanca: false,
    })
  })

  it("de Você até fechar o passo e voltar, a pessoa chega em Você sem /mudanca empilhada", () => {
    let historico: Entrada[] = [
      { href: "/voce", estado: null },
      { href: "/mudanca", estado: null },
    ]
    const acoes: AcaoDoPasso[] = [
      acaoAoEscolherPasso("g1a", "", undefined, true),
      acaoAoEscolherPasso("g1b", "g1a", { dentroDaMudanca: true }, true),
      acaoAoEscolherPasso("", "g1b", { dentroDaMudanca: true }, true),
    ]
    for (const acao of acoes) historico = aplicar(historico, acao)
    expect(historico.map((entrada) => entrada.href)).toEqual(["/voce", "/mudanca"])
    historico = aplicar(historico, { tipo: "voltar" })
    expect(historico.map((entrada) => entrada.href)).toEqual(["/voce"])
  })
})
