import type { ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { Badge } from "@/src/ui/Badge"
import { Button } from "@/src/ui/Button"
import { Card } from "@/src/ui/Card"
import { Chip } from "@/src/ui/Chip"
import { Icon } from "@/src/ui/Icon"
import { IconButton } from "@/src/ui/IconButton"
import { ICONES } from "@/src/ui/icones/gerados"

const html = (elemento: ReactElement) => renderToStaticMarkup(elemento)

describe("Icon", () => {
  it("todo ícone do mapa fechado tem os pesos regular e fill", () => {
    for (const [nome, pesos] of Object.entries(ICONES)) {
      expect(pesos.regular, nome).toMatch(/^[Mm]/)
      expect(pesos.fill, nome).toMatch(/^[Mm]/)
    }
    // os da barra inferior mudam de verdade ao ficar ativos
    for (const nome of [
      "inicio",
      "comunidade",
      "mercado",
      "voce",
      "conversas",
      "salvar",
    ] as const) {
      expect(ICONES[nome].fill, nome).not.toBe(ICONES[nome].regular)
    }
  })

  it("sem rótulo é decorativo; com rótulo vira imagem nomeada", () => {
    expect(html(Icon({ nome: "busca" }))).toContain('aria-hidden="true"')
    const nomeado = html(Icon({ nome: "busca", rotulo: "Buscar" }))
    expect(nomeado).toContain('role="img"')
    expect(nomeado).toContain('aria-label="Buscar"')
    expect(nomeado).not.toContain("aria-hidden")
  })
})

describe("Button", () => {
  it("é type=button por padrão e expõe variante e tamanho", () => {
    const saida = html(Button({ variante: "secondary", tamanho: "lg", children: "Salvar" }))
    expect(saida).toContain('type="button"')
    expect(saida).toContain('data-variante="secondary"')
    expect(saida).toContain('data-tamanho="lg"')
  })

  it("carregando: aria-busy e o clique não dispara", () => {
    let cliques = 0
    const saida = html(Button({ status: "loading", onClick: () => cliques++, children: "Enviar" }))
    expect(saida).toContain('aria-busy="true"')
    expect(saida).toContain("bv-button__spinner")
    expect(cliques).toBe(0)
  })

  it("concluído: anuncia na região viva", () => {
    expect(html(Button({ status: "done", children: "Enviar" }))).toContain(
      '<span class="bv-sr" aria-live="polite">Concluído</span>',
    )
  })

  it("prova negativa: ocioso não anuncia nem fica ocupado", () => {
    const saida = html(Button({ children: "Enviar" }))
    expect(saida).not.toContain("aria-busy")
    expect(saida).toContain('<span class="bv-sr" aria-live="polite"></span>')
  })
})

describe("IconButton", () => {
  it("tem nome acessível e troca para fill quando ativo", () => {
    const inativo = html(IconButton({ icone: "salvar", rotulo: "Salvar anúncio" }))
    const ativo = html(IconButton({ icone: "salvar", rotulo: "Salvar anúncio", ativo: true }))
    expect(inativo).toContain('aria-label="Salvar anúncio"')
    expect(inativo).toContain(ICONES.salvar.regular)
    expect(ativo).toContain(ICONES.salvar.fill)
    expect(ativo).toContain("data-ativo")
  })
})

describe("Card, Chip e Badge", () => {
  it("Card plano por padrão e elemento semântico escolhido", () => {
    const saida = html(Card({ como: "article", children: "x" }))
    expect(saida).toMatch(/^<article class="bv-card" data-elevacao="flat"/)
  })

  it("Chip expõe o estado em aria-pressed e mostra o check só quando ativo", () => {
    const ativo = html(Chip({ selecionado: true, children: "Grátis" }))
    const inativo = html(Chip({ selecionado: false, children: "Grátis" }))
    expect(ativo).toContain('aria-pressed="true"')
    expect(ativo).toContain(ICONES.confirmado.regular)
    expect(inativo).toContain('aria-pressed="false"')
    expect(inativo).not.toContain("<svg")
  })

  it("Badge de estado traz ícone; neutro não", () => {
    expect(html(Badge({ tom: "danger", children: "Recusado" }))).toContain("<svg")
    expect(html(Badge({ tom: "neutral", children: "Novo" }))).not.toContain("<svg")
  })
})
