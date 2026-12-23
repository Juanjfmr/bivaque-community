import { createElement, useState } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ProvedorDeAvisos, useAvisos } from "@/src/ds/componentes/Aviso"
import { prepararFotos } from "@/src/ds/componentes/CampoFotos"
import { CampoPreco, limparPreco } from "@/src/ds/componentes/CampoPreco"
import { CartoesDeEscolha } from "@/src/ds/componentes/CartoesDeEscolha"
import { GrupoBotoes } from "@/src/ds/componentes/GrupoBotoes"
import { executarAcao } from "@/src/ds/componentes/ListaDeslizavel"
import { Pilulas } from "@/src/ds/componentes/Pilulas"
import { Segmentado } from "@/src/ds/componentes/Segmentado"
import { reduzirFoto } from "@/src/ds/foto"

const addEstavel = vi.hoisted(() => () => "id")
/* como no Base UI: o gerente é um objeto novo a cada mudança; `add` é o mesmo */
vi.mock("@base-ui/react/toast", () => ({
  Toast: { useToastManager: () => ({ add: addEstavel, toasts: [] }) },
}))

afterEach(() => vi.unstubAllGlobals())

describe("foto", () => {
  const arquivo = new File(["x"], "a.jpg", { type: "image/jpeg" })
  const armar = (codificar: (tipo: string, largura: number) => string) => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 1000, height: 800, close() {} }))
    vi.stubGlobal("document", {
      createElement: () => {
        const tela = {
          width: 0,
          height: 0,
          getContext: () => ({ drawImage() {}, fillRect() {} }),
          toDataURL: (tipo: string) => codificar(tipo, tela.width),
        }
        return tela
      },
    })
  }

  it("quando o navegador devolve PNG no lugar de WebP, usa JPEG", async () => {
    armar((tipo) => (tipo === "image/webp" ? "data:image/png;base64,AAA" : `data:${tipo};base64,A`))
    expect(await reduzirFoto(arquivo)).toMatch(/^data:image\/jpeg/)
  })

  it("encolhe até caber no teto, e recusa se não couber", async () => {
    armar((tipo, largura) => `data:${tipo};base64,${"A".repeat(largura * 10)}`)
    expect((await reduzirFoto(arquivo, 720, 2000)).length).toBeLessThanOrEqual(2000)
    await expect(reduzirFoto(arquivo, 720, 10)).rejects.toThrow("grande demais")
  })
})

describe("preço em reais inteiros", () => {
  it.each([
    ["50,00", "50"],
    ["1.500,00", "1500"],
    ["1.500", "1500"],
    ["50.5", "50"],
    ["R$ 20", "20"],
    ["", ""],
  ])("%s vira %s", (digitado, reais) => expect(limparPreco(digitado)).toBe(reais))

  it("mostra o valor recebido", () => {
    expect(
      renderToStaticMarkup(createElement(CampoPreco, { valor: "50", onChange: () => {} })),
    ).toContain('value="50"')
  })
})

describe("várias fotos", () => {
  it("libera o formulário e devolve as que abriram", async () => {
    const setOcupado = vi.fn()
    const arquivos = [new File(["a"], "a.jpg"), new File(["b"], "b.jpg")]
    const saida = await prepararFotos(arquivos, setOcupado, async (a) => {
      if (a.name === "b.jpg") throw new Error("não abriu")
      return "foto-a"
    })
    expect(saida).toEqual({ novas: ["foto-a"], falhou: "não abriu" })
    expect(setOcupado.mock.calls).toEqual([[true], [false]])
  })
})

describe("aviso", () => {
  it("avisar mantém a identidade entre renderizações", () => {
    const vistos: unknown[] = []
    function Sonda() {
      const [n, setN] = useState(0)
      vistos.push(useAvisos())
      if (n < 2) setN(n + 1)
      return null
    }
    renderToStaticMarkup(createElement(ProvedorDeAvisos, null, createElement(Sonda)))
    expect(vistos).toHaveLength(3)
    expect(new Set(vistos).size).toBe(1)
  })
})

describe("escolha única é um grupo de rádio com um só item ativo", () => {
  const ops: [string, string][] = [
    ["a", "Um"],
    ["b", "Dois"],
  ]
  const nada = () => {}
  it.each([
    ["Segmentado", createElement(Segmentado, { ops, valor: "b", onChange: nada, rotulo: "r" })],
    ["Pilulas", createElement(Pilulas, { ops, valor: "b", onChange: nada, rotulo: "r" })],
    [
      "GrupoBotoes",
      createElement(GrupoBotoes, {
        opcoes: ops.map(([valor, rotulo]) => ({ valor, rotulo })),
        valor: "b",
        onChange: nada,
        rotulo: "r",
      }),
    ],
    [
      "CartoesDeEscolha",
      createElement(CartoesDeEscolha, {
        ops: ops.map(([v, t]) => ({ v, t, icone: "home" as const })),
        valor: "b",
        trocar: nada,
        rotulo: "r",
      }),
    ],
  ])("%s", (_, elemento) => {
    const saida = renderToStaticMarkup(elemento)
    expect(saida).toContain('role="radiogroup"')
    expect(saida.match(/role="radio"/g)).toHaveLength(2)
    /* o tabindex 0 é posto no navegador, no item ativo da composição */
    expect(saida.match(/data-composite-item-active/g)).toHaveLength(1)
  })
})

describe("linha deslizável", () => {
  it("sabe quando a ação falhou, para a linha voltar", async () => {
    expect(await executarAcao(() => {})).toBe(true)
    expect(await executarAcao(async () => false)).toBe(false)
    expect(
      await executarAcao(async () => {
        throw new Error("sem rede")
      }),
    ).toBe(false)
  })
})
