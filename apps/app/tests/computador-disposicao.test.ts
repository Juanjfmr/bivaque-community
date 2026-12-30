import { describe, expect, it } from "vitest"
import { rotaPorNome } from "@/lib/navegacao/rotas"
import { acoesDeCriar } from "@/src/criar/acoes"
import { disposicaoPara, larguraEmRem, modoDaFolha } from "@/src/ds/disposicao"
import { temColunasProprias } from "@/src/navegacao/abas"

describe("colunas e menu decididos em rem", () => {
  it("abaixo de 62,5rem é uma coluna, sem menu lateral", () => {
    for (const largura of [0, 20, 62.49]) {
      const d = disposicaoPara(largura)
      expect(d.umaColuna, String(largura)).toBe(true)
      expect(d.nivel, String(largura)).toBe(0)
      expect(d.menuComNome).toBe(false)
    }
  })

  it("de 62,5rem a lista fica ao lado e o menu tem 6rem com nome embaixo", () => {
    const d = disposicaoPara(62.5)
    expect(d.umaColuna).toBe(false)
    expect(d.nivel).toBe(1)
    expect(d.listaEmRem).toBe(22.5)
    expect(d.menuEmRem).toBe(6)
    expect(d.menuComNome).toBe(false)
  })

  it("a lista cresce para 25,75rem a partir de 75rem, e só a partir daí (negativo em 74,99)", () => {
    expect(disposicaoPara(74.99).listaEmRem).toBe(22.5)
    expect(disposicaoPara(75).listaEmRem).toBe(25.75)
    expect(disposicaoPara(75).menuEmRem).toBe(6)
  })

  it("de 100rem o menu tem 15rem e o nome ao lado; em 99,99 ainda é o de 6rem (negativo)", () => {
    expect(disposicaoPara(99.99)).toMatchObject({ nivel: 1, menuEmRem: 6, menuComNome: false })
    expect(disposicaoPara(100)).toMatchObject({
      nivel: 2,
      menuEmRem: 15,
      menuComNome: true,
      listaEmRem: 25.75,
    })
  })

  it("largura inválida cai em uma coluna, nunca em tela larga", () => {
    expect(disposicaoPara(Number.NaN).umaColuna).toBe(true)
    expect(disposicaoPara(-5).umaColuna).toBe(true)
  })

  it("a mesma janela em pixels comporta menos colunas com a letra maior", () => {
    expect(larguraEmRem(1366, 16)).toBeCloseTo(85.375)
    expect(larguraEmRem(1366, 32)).toBeCloseTo(42.6875)
    expect(disposicaoPara(larguraEmRem(1366, 16)).umaColuna).toBe(false)
    expect(disposicaoPara(larguraEmRem(1366, 32)).umaColuna).toBe(true)
    expect(disposicaoPara(larguraEmRem(1920, 32)).umaColuna).toBe(true)
    expect(disposicaoPara(larguraEmRem(1920, 16)).menuEmRem).toBe(15)
  })

  it("fonte zero ou inválida não divide por zero (negativo)", () => {
    expect(larguraEmRem(1366, 0)).toBe(0)
    expect(larguraEmRem(Number.NaN, 16)).toBe(0)
  })
})

describe("folha no computador", () => {
  it("curta abre no centro; alta ou ajustável abre ao lado", () => {
    expect(modoDaFolha({})).toBe("centro")
    expect(modoDaFolha({ alta: true })).toBe("lado")
    expect(modoDaFolha({ ajustavel: true })).toBe("lado")
    expect(modoDaFolha({ cheia: true })).toBe("cheia")
    expect(modoDaFolha({ cheia: true, alta: true })).toBe("cheia")
  })

  it("o chamador ainda pode fixar o lado, e a escolha explícita vence (positivo e negativo)", () => {
    expect(modoDaFolha({ alta: true, noComputador: "centro" })).toBe("centro")
    expect(modoDaFolha({ noComputador: "lado" })).toBe("lado")
  })
})

describe("rotas com coluna própria e ações do Criar", () => {
  it("só as telas com lista e detalhe têm colunas com rolagem própria no computador", () => {
    for (const caminho of [
      "/comunidade",
      "/pergunta/p1",
      "/anuncio/a1",
      "/negocios",
      "/negocio/n1",
      "/voce",
      "/salvos",
      "/bloqueados",
      "/conversas",
      "/conversa/c1",
      "/meu-negocio",
    ]) {
      expect(temColunasProprias(caminho), caminho).toBe(true)
    }
    for (const caminho of [
      "/",
      "/inicio",
      "/avisos",
      "/negocios/x",
      "/negocio/",
      "/voce/qualquer",
      "/salvos/x",
      "/anunciar",
      "/anuncio/a1/editar",
      "/comunidade/x",
      "/pergunta/",
      "/perguntar",
      "/conversa/",
      "/conversas/x",
    ]) {
      expect(temColunasProprias(caminho), caminho).toBe(false)
    }
  })

  it("o Criar só oferece ações que já têm tela no app", () => {
    expect(acoesDeCriar(false).map((acao) => acao.rotulo)).toEqual([
      "Fazer uma pergunta",
      "Indicar um negócio",
      "Anunciar um desapego",
      "Divulgar meu negócio",
    ])
    for (const acao of acoesDeCriar(false)) {
      expect(rotaPorNome(acao.nome)?.caminho, acao.nome).toBeTruthy()
    }
  })

  it("quem já tem negócio cuida dele, em vez de divulgar", () => {
    const [comNegocio, semNegocio] = [true, false].map((tem) => acoesDeCriar(tem).at(-1))
    expect(comNegocio).toMatchObject({
      nome: "meu-negocio",
      rotulo: "Cuidar do meu negócio",
      texto: "Mude horário, fotos e descrição",
    })
    expect(semNegocio).toMatchObject({ nome: "meu-negocio", rotulo: "Divulgar meu negócio" })
  })
})
