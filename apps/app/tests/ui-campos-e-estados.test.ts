import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { rotuloDePreco } from "@/lib/formato"
import { EmptyState } from "@/src/ui/EmptyState"
import { ErrorState } from "@/src/ui/ErrorState"
import { Input } from "@/src/ui/Field"
import { Price } from "@/src/ui/Price"

describe("preço canônico", () => {
  it("0 é Grátis, sem valor é A combinar, vendido esconde o número", () => {
    expect(rotuloDePreco(0)).toBe("Grátis")
    expect(rotuloDePreco(null)).toBe("A combinar")
    expect(rotuloDePreco(undefined)).toBe("A combinar")
    expect(rotuloDePreco(1250, { vendido: true })).toBe("Vendido")
    expect(rotuloDePreco(1250).replace(/\s/g, " ")).toBe("R$ 1.250")
  })

  it("Price usa o papel bv-price e marca vendido", () => {
    const saida = renderToStaticMarkup(Price({ valor: 10, vendido: true }))
    expect(saida).toContain('class="bv-price"')
    expect(saida).toContain("data-vendido")
    expect(saida).not.toMatch(/\d/)
  })
})

describe("Input", () => {
  it("liga rótulo, ajuda e erro por ARIA", () => {
    const saida = renderToStaticMarkup(
      createElement(Input, {
        rotulo: "Bairro",
        descricao: "Como aparece no anúncio",
        erro: "Informe o bairro",
      }),
    )
    const id = saida.match(/<input[^>]* id="([^"]+)"/)?.[1]
    expect(id).toBeTruthy()
    expect(saida).toContain(`for="${id}"`)
    expect(saida).toContain('aria-invalid="true"')
    expect(saida).toContain(`aria-describedby="${id}-descricao ${id}-erro"`)
  })

  it("prova negativa: sem erro não há aria-invalid nem mensagem", () => {
    const saida = renderToStaticMarkup(createElement(Input, { rotulo: "Bairro" }))
    expect(saida).not.toContain("aria-invalid")
    expect(saida).not.toContain("aria-describedby")
    expect(saida).not.toContain("bv-field__erro")
  })
})

describe("estados", () => {
  it("ErrorState distingue rede de servidor e oferece nova tentativa", () => {
    const rede = renderToStaticMarkup(
      ErrorState({ oQue: "os anúncios", tipo: "rede", aoTentarDeNovo: () => {} }),
    )
    const servidor = renderToStaticMarkup(
      ErrorState({ oQue: "os anúncios", tipo: "servidor", aoTentarDeNovo: () => {} }),
    )
    expect(rede).toContain("Sem conexão para carregar os anúncios")
    expect(servidor).toContain("Não conseguimos carregar os anúncios")
    expect(rede).toContain('role="alert"')
    expect(servidor).toContain("Tentar de novo")
  })

  it("EmptyState compacto mostra título e ação numa linha", () => {
    const saida = renderToStaticMarkup(
      EmptyState({ titulo: "Nada salvo ainda", acao: "Explorar", variante: "compact" }),
    )
    expect(saida).toContain('data-variante="compact"')
    expect(saida).toContain("Nada salvo ainda")
  })
})
