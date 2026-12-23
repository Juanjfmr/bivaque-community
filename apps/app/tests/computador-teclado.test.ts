import { describe, expect, it } from "vitest"
import { campoDeBuscaFocavel, estaOcupado, teclaDeBusca } from "@/src/navegacao/atalhos"
import { temMudancaNoDetalhe } from "@/src/navegacao/detalhe"
import {
  acaoDaTeclaDaLista,
  consumirFocoNaLinhaPorSeta,
  consumirLinhaPorSeta,
  limparLinhaPorSeta,
  marcarLinhaPorSeta,
  proximoItemDaLista,
} from "@/src/navegacao/teclado"

describe("atalho / da busca", () => {
  it("dispara com a barra sozinha quando a pessoa não está escrevendo", () => {
    expect(teclaDeBusca({ key: "/" })).toBe(true)
    expect(teclaDeBusca({ key: "/", digitando: false, ocupado: false })).toBe(true)
  })

  it("não rouba a barra de campo de texto (positivo e negativo)", () => {
    expect(teclaDeBusca({ key: "/", digitando: true })).toBe(false)
    expect(teclaDeBusca({ key: "/", digitando: true, ctrlKey: false })).toBe(false)
  })

  it("ignora combinações com Ctrl, Meta ou Alt", () => {
    expect(teclaDeBusca({ key: "/", ctrlKey: true })).toBe(false)
    expect(teclaDeBusca({ key: "/", metaKey: true })).toBe(false)
    expect(teclaDeBusca({ key: "/", altKey: true })).toBe(false)
  })

  it("não dispara com menu, folha ou diálogo aberto", () => {
    expect(teclaDeBusca({ key: "/", ocupado: true })).toBe(false)
  })

  it("outras teclas não abrem a busca (negativo)", () => {
    for (const key of ["a", "?", "Escape", "Enter", " ", "/"]) {
      if (key === "/") continue
      expect(teclaDeBusca({ key }), key).toBe(false)
    }
    expect(teclaDeBusca({ key: "" })).toBe(false)
  })
})

describe("setas da lista e do detalhe", () => {
  const ids = ["p1", "p2", "p3"]

  it("desce e sobe um item por vez", () => {
    expect(proximoItemDaLista(ids, "p1", "ArrowDown")).toBe("p2")
    expect(proximoItemDaLista(ids, "p3", "ArrowUp")).toBe("p2")
  })

  it("sem item aberto, a primeira seta abre o primeiro", () => {
    expect(proximoItemDaLista(ids, "", "ArrowDown")).toBe("p1")
    expect(proximoItemDaLista(ids, "", "ArrowUp")).toBe("p1")
  })

  it("não passa das pontas nem troca o que já está aberto (negativo)", () => {
    expect(proximoItemDaLista(ids, "p1", "ArrowUp")).toBeNull()
    expect(proximoItemDaLista(ids, "p3", "ArrowDown")).toBeNull()
    expect(proximoItemDaLista(["p1"], "p1", "ArrowDown")).toBeNull()
  })

  it("lista vazia ou tecla que não é seta não escolhe nada", () => {
    expect(proximoItemDaLista([], "p1", "ArrowDown")).toBeNull()
    expect(proximoItemDaLista(ids, "p2", "Enter")).toBeNull()
    expect(proximoItemDaLista(ids, "p2", "a")).toBeNull()
  })

  it("item aberto fora da lista atual recomeça do primeiro", () => {
    expect(proximoItemDaLista(ids, "antigo", "ArrowDown")).toBe("p1")
  })
})

function documentoCom(...encontrados: string[]): Document {
  return {
    querySelector: (seletor: string) =>
      seletor
        .split(",")
        .map((parte) => parte.trim())
        .some((parte) => encontrados.includes(parte))
        ? ({} as Element)
        : null,
  } as unknown as Document
}

describe("decidir a tecla da lista com detalhe ao lado", () => {
  const base = {
    tecla: "ArrowDown",
    ids: ["p1", "p2", "p3"],
    atual: "p1",
    podeFechar: true,
    digitando: false,
    ocupado: false,
    naColunaDaLista: true,
    temMudancaNoDetalhe: false,
  }

  it("seta troca o item com o foco no body ou na coluna da lista", () => {
    expect(acaoDaTeclaDaLista(base)).toEqual({ tipo: "escolher", id: "p2" })
    expect(acaoDaTeclaDaLista({ ...base, tecla: "ArrowUp", atual: "p2" })).toEqual({
      tipo: "escolher",
      id: "p1",
    })
  })

  it("com o foco no detalhe a seta não troca o item (rola o detalhe)", () => {
    expect(acaoDaTeclaDaLista({ ...base, naColunaDaLista: false })).toBeNull()
  })

  it("Esc fecha quando não há campo nem formulário com mudança no detalhe", () => {
    expect(acaoDaTeclaDaLista({ ...base, tecla: "Escape" })).toEqual({ tipo: "fechar" })
  })

  it("Esc não fecha com edição de resposta ou formulário com texto no detalhe", () => {
    expect(acaoDaTeclaDaLista({ ...base, tecla: "Escape", temMudancaNoDetalhe: true })).toBeNull()
  })

  it("seta não troca o item com formulário alterado no detalhe", () => {
    expect(acaoDaTeclaDaLista({ ...base, temMudancaNoDetalhe: true })).toBeNull()
  })

  it("campo de texto e diálogo/menu/folha abertos ficam com as teclas", () => {
    expect(acaoDaTeclaDaLista({ ...base, digitando: true })).toBeNull()
    expect(acaoDaTeclaDaLista({ ...base, tecla: "Escape", digitando: true })).toBeNull()
    expect(acaoDaTeclaDaLista({ ...base, ocupado: true })).toBeNull()
    expect(acaoDaTeclaDaLista({ ...base, tecla: "Escape", ocupado: true })).toBeNull()
  })

  it("sem fechar disponível ou com tecla que não é seta/Esc não age (negativo)", () => {
    expect(acaoDaTeclaDaLista({ ...base, tecla: "Escape", podeFechar: false })).toBeNull()
    expect(acaoDaTeclaDaLista({ ...base, tecla: "Enter" })).toBeNull()
    expect(acaoDaTeclaDaLista({ ...base, tecla: "/" })).toBeNull()
  })
})

describe("marca de foco na linha trocada pela seta", () => {
  it("marca de foco na linha trocada pela seta", () => {
    limparLinhaPorSeta()
    expect(consumirLinhaPorSeta("p2")).toBe(false)
    expect(consumirFocoNaLinhaPorSeta("p2")).toBe(false)
    marcarLinhaPorSeta("p2")
    expect(consumirLinhaPorSeta("p2")).toBe(true)
    expect(consumirLinhaPorSeta("p2")).toBe(false)
    expect(consumirFocoNaLinhaPorSeta("p2")).toBe(true)
    expect(consumirFocoNaLinhaPorSeta("p2")).toBe(false)
    marcarLinhaPorSeta("p3")
    limparLinhaPorSeta()
    expect(consumirLinhaPorSeta("p3")).toBe(false)
    expect(consumirFocoNaLinhaPorSeta("p3")).toBe(false)
  })
})

describe("atalhos com diálogo, menu ou folha aberto", () => {
  it("menu, folha, diálogo e alerta contam como ocupado", () => {
    for (const seletor of ["[data-folha]", "[role=menu]", "[role=dialog]", "[role=alertdialog]"]) {
      expect(estaOcupado(documentoCom(seletor)), seletor).toBe(true)
    }
  })

  it("tela livre não está ocupada; data-visor não existe (negativo)", () => {
    expect(estaOcupado(documentoCom())).toBe(false)
    expect(estaOcupado(documentoCom("[data-visor]"))).toBe(false)
  })

  it("/ só foca campo de busca real; atalho em botão leva à Busca", () => {
    expect(campoDeBuscaFocavel(null)).toBeNull()
    expect(campoDeBuscaFocavel({ tagName: "BUTTON" } as HTMLElement)).toBeNull()
    const campo = { tagName: "INPUT" } as HTMLInputElement
    expect(campoDeBuscaFocavel(campo)).toBe(campo)
  })
})

describe("mudança em formulário no detalhe", () => {
  function documentoComCampos(campos: readonly Record<string, unknown>[]): Document {
    return {
      querySelectorAll: () => campos,
    } as unknown as Document
  }

  it("textarea ou entrada com texto e caixa marcada contam como mudança", () => {
    expect(
      temMudancaNoDetalhe(documentoComCampos([{ tagName: "TEXTAREA", value: "Resposta" }])),
    ).toBe(true)
    expect(
      temMudancaNoDetalhe(documentoComCampos([{ tagName: "INPUT", type: "text", value: "Oi" }])),
    ).toBe(true)
    expect(
      temMudancaNoDetalhe(
        documentoComCampos([
          { tagName: "INPUT", type: "checkbox", checked: true, defaultChecked: false },
        ]),
      ),
    ).toBe(true)
  })

  it("formulário vazio ou sem alteração não segura Esc e seta (negativo)", () => {
    expect(temMudancaNoDetalhe(documentoComCampos([]))).toBe(false)
    expect(temMudancaNoDetalhe(documentoComCampos([{ tagName: "TEXTAREA", value: "   " }]))).toBe(
      false,
    )
    expect(
      temMudancaNoDetalhe(
        documentoComCampos([
          { tagName: "INPUT", type: "checkbox", checked: true, defaultChecked: true },
        ]),
      ),
    ).toBe(false)
  })
})
