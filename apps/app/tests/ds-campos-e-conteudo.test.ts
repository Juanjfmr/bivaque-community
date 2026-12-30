import { Drawer } from "@base-ui/react/drawer"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { rotuloDePreco } from "@/lib/formato"
import { cn } from "@/src/ds/cn"
import { Avatar } from "@/src/ds/componentes/Avatar"
import { BarraNav } from "@/src/ds/componentes/BarraNav"
import { Campo } from "@/src/ds/componentes/Campo"
import { CampoBuscaBotao } from "@/src/ds/componentes/CampoBusca"
import { CartaoDesapego } from "@/src/ds/componentes/CartaoDesapego"
import { CodigoOTP, limparCodigo } from "@/src/ds/componentes/CodigoOTP"
import { Entrada } from "@/src/ds/componentes/Entrada"
import { LinhaAjuste } from "@/src/ds/componentes/LinhaAjuste"
import { LinhaNegocio } from "@/src/ds/componentes/LinhaNegocio"
import { Estado } from "@/src/ds/padroes/Estado"
import { FolhaCabecalho } from "@/src/ds/padroes/Folha"

describe("CodigoOTP", () => {
  it("aceita só dígitos, até seis", () => {
    expect(limparCodigo("12a-3 4567890")).toBe("123456")
    expect(limparCodigo("abc")).toBe("")
    expect(limparCodigo("ab-12 cd", true)).toBe("ab12cd")
  })

  it("é um único campo com preenchimento automático", () => {
    const saida = renderToStaticMarkup(createElement(CodigoOTP, { valor: "12", alterar: () => {} }))
    expect(saida.match(/<input/g)).toHaveLength(1)
    expect(saida).toContain('autoComplete="one-time-code"')
    expect(saida).toContain('inputMode="numeric"')
    expect(saida).toContain('aria-label="Código de seis dígitos"')
  })
})

describe("Campo", () => {
  it("liga rótulo e erro por ARIA", () => {
    const saida = renderToStaticMarkup(
      createElement(Campo, {
        id: "bairro",
        rotulo: "Bairro",
        erro: "Informe o bairro",
        // biome-ignore lint/correctness/noChildrenProp: sem JSX no .ts, e o tipo exige children nas props
        children: createElement(Entrada),
      }),
    )
    expect(saida).toContain('for="bairro"')
    expect(saida).toContain('aria-invalid="true"')
    expect(saida).toContain("Informe o bairro")
  })
})

describe("folha", () => {
  it("o cabeçalho dá o título e o fechar", () => {
    const saida = renderToStaticMarkup(
      createElement(
        Drawer.Root,
        { open: true },
        createElement(FolhaCabecalho, { titulo: "Filtros" }),
      ),
    )
    expect(saida).toMatch(/<h2[^>]*>Filtros<\/h2>/)
    expect(saida).toContain('aria-label="Fechar"')
  })
})

describe("conteúdo", () => {
  const nada = () => {}

  it("preço canônico: 0 é Grátis, sem valor é A combinar, vendido esconde o número", () => {
    expect(rotuloDePreco(0)).toBe("Grátis")
    expect(rotuloDePreco(null)).toBe("A combinar")
    expect(rotuloDePreco(undefined)).toBe("A combinar")
    expect(rotuloDePreco(1250, { vendido: true })).toBe("Vendido")
    expect(rotuloDePreco(1250).replace(/\s/g, " ")).toBe("R$ 1.250")
    const saida = renderToStaticMarkup(
      createElement(CartaoDesapego, { titulo: "Berço", preco: 0, onAbrir: nada }),
    )
    expect(saida).toContain("Grátis")
  })

  it("a linha de negócio abre e salva por botões com nome", () => {
    const saida = renderToStaticMarkup(
      createElement(LinhaNegocio, {
        negocio: { nome: "Frio Norte", tipo: "Ar-condicionado" },
        salvo: false,
        aoAbrir: nada,
        aoAlternarSalvo: nada,
      }),
    )
    expect(saida).toContain("Frio Norte")
    expect(saida).toContain("<button")
  })

  it("o atalho de busca inclui o texto visível no nome acessível", () => {
    const saida = renderToStaticMarkup(
      createElement(CampoBuscaBotao, {
        texto: "Escreva, como “chaveiro”",
        rotulo: "Buscar em Manaus",
        onClick: nada,
      }),
    )
    expect(saida).toContain('aria-label="Escreva, como “chaveiro” — Buscar em Manaus"')
  })

  it("linha selecionada usa texto de contraste do céu na descrição", () => {
    const atual = renderToStaticMarkup(
      createElement(LinhaAjuste, {
        titulo: "Bicicleta",
        desc: "Centro · usado",
        atual: true,
        onClick: nada,
      }),
    )
    expect(atual).toContain('aria-current="true"')
    expect(atual).toContain("text-ceu-foreground")
    const normal = renderToStaticMarkup(
      createElement(LinhaAjuste, { titulo: "Bicicleta", desc: "Centro · usado", onClick: nada }),
    )
    expect(normal).toContain("text-muted-foreground")
    const negocioAtual = renderToStaticMarkup(
      createElement(LinhaNegocio, {
        negocio: { nome: "Frio Norte", tipo: "Ar-condicionado" },
        atual: true,
        salvo: false,
        aoAbrir: nada,
        aoAlternarSalvo: nada,
      }),
    )
    expect(negocioAtual).toContain("text-ceu-foreground")
  })

  it("a navegação marca a aba atual", () => {
    const saida = renderToStaticMarkup(
      createElement(BarraNav, {
        abas: [{ id: "explorar", icone: "explore", rotulo: "Explorar" }],
        atual: "explorar",
        aoTrocar: nada,
      }),
    )
    expect(saida).toContain('aria-current="page"')
    expect(saida).toContain("Explorar")
  })

  it("avatar sem iniciais ainda desenha", () => {
    expect(renderToStaticMarkup(createElement(Avatar, {}))).not.toBe("")
  })

  it("estado de erro é alerta e oferece tentar de novo", () => {
    const saida = renderToStaticMarkup(
      createElement(Estado, {
        tipo: "erro",
        titulo: "Não carregou",
        acao: "Tentar de novo",
        onAcao: nada,
      }),
    )
    expect(saida).toContain('role="alert"')
    expect(saida).toContain("Tentar de novo")
  })

  it("estado vazio só leva o + quando a ação cria alguma coisa", () => {
    const vazio = (acao: string) =>
      renderToStaticMarkup(
        createElement(Estado, { tipo: "vazio", titulo: "Nada aqui", acao, onAcao: nada }),
      )
    expect(vazio("Fazer uma pergunta")).toContain('data-icon="add"')
    expect(vazio("Sugerir um lugar")).toContain('data-icon="add"')
    for (const acao of ["Limpar", "Explorar a cidade", "Ver desapegos"]) {
      expect(vazio(acao), acao).not.toContain('data-icon="add"')
    }
  })
})

describe("cn", () => {
  it("espaço de coluna e de linha convivem; o geral apaga os dois", () => {
    expect(cn("gap-x-2.5 gap-y-3")).toBe("gap-x-2.5 gap-y-3")
    expect(cn("gap-x-2 gap-y-3", "gap-4")).toBe("gap-4")
  })

  it("tamanho e cor de texto não se anulam", () => {
    expect(cn("text-legenda", "text-primary")).toBe("text-legenda text-primary")
    expect(cn("text-primary", "text-legenda")).toBe("text-primary text-legenda")
  })

  it("no mesmo grupo e na mesma variante, a última vence", () => {
    expect(cn("text-corpo px-4", "text-legenda p-2")).toBe("text-legenda p-2")
    expect(cn("bg-primary hover:bg-muted", "bg-card")).toBe("hover:bg-muted bg-card")
  })

  it("o recorte do fundo não apaga a cor do fundo", () => {
    expect(cn("bg-secondary", "bg-clip-padding")).toBe("bg-secondary bg-clip-padding")
  })
})
