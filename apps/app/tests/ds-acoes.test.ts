import { createElement, type ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { montarAviso } from "@/src/ds/componentes/Aviso"
import { Botao, type PropsBotao } from "@/src/ds/componentes/Botao"
import { BotaoIcone } from "@/src/ds/componentes/BotaoIcone"
import { BotaoSalvar } from "@/src/ds/componentes/BotaoSalvar"
import { Chip } from "@/src/ds/componentes/Chip"
import { ICONES } from "@/src/ds/icones.gerados"

type Botaozinho = ReactElement<{
  disabled?: boolean
  "aria-disabled"?: boolean
  onClick: (ev: unknown) => void
}>

describe("Botao", () => {
  const montar = (props: PropsBotao) => Botao(props) as Botaozinho

  it("carregando anuncia, mantém o foco e não dispara de novo", () => {
    const onClick = vi.fn()
    const botao = montar({ carregando: true, onClick, children: "Salvar" })
    const preventDefault = vi.fn()
    botao.props.onClick({ preventDefault })
    expect(botao.props["aria-disabled"]).toBe(true)
    expect(botao.props.disabled).toBeUndefined()
    expect(onClick).not.toHaveBeenCalled()
    expect(preventDefault).toHaveBeenCalled()
    const saida = renderToStaticMarkup(createElement(Botao, { carregando: true }, "Salvar"))
    expect(saida).toContain('aria-busy="true"')
    expect(saida).toContain('type="button"')
  })

  it("parado, dispara uma vez por toque", () => {
    const onClick = vi.fn()
    montar({ onClick, children: "Salvar" }).props.onClick({})
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})

describe("botões só de ícone", () => {
  it("têm nome acessível e o salvar diz o estado", () => {
    expect(
      renderToStaticMarkup(createElement(BotaoIcone, { icone: "share", rotulo: "Compartilhar" })),
    ).toContain('aria-label="Compartilhar"')
    const salvo = renderToStaticMarkup(
      createElement(BotaoSalvar, { salvo: true, aoAlternar: () => {} }),
    )
    expect(salvo).toMatch(/aria-label="[^"]+"/)
    expect(salvo).toContain('aria-pressed="true"')
  })

  it("o Chip ligado é anunciado", () => {
    // biome-ignore lint/correctness/noChildrenProp: sem JSX no .ts, e o tipo exige children nas props
    expect(renderToStaticMarkup(createElement(Chip, { on: true, children: "Aberto" }))).toContain(
      'aria-pressed="true"',
    )
  })
})

describe("aviso", () => {
  it("oferece Desfazer só quando há o que desfazer", () => {
    const desfazer = vi.fn()
    const aviso = montarAviso({ texto: "Removido", desfazer })
    expect(aviso.title).toBe("Removido")
    expect(aviso.actionProps?.children).toBe("Desfazer")
    aviso.actionProps?.onClick()
    expect(desfazer).toHaveBeenCalledTimes(1)
    expect("actionProps" in montarAviso({ texto: "Salvo" })).toBe(false)
    expect(montarAviso({ texto: "Falhou", tipo: "erro" }).priority).toBe("high")
  })
})

describe("ícones", () => {
  it("cada nome gerado tem desenho", () => {
    for (const desenhos of Object.values(ICONES)) expect(desenhos[0].length).toBeGreaterThan(0)
  })
})
