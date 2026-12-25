import { describe, expect, it } from "vitest"
import { rotaPorNome } from "@/lib/navegacao/rotas"
import { FASES, NOMES_MES, PASSOS, TEXTOS_DA_MUDANCA } from "@/src/mudanca/conteudo"
import {
  ajustarEscolhaAoAno,
  aplicarPasso,
  baseDaAgenda,
  dataPorExtenso,
  datasDaAgenda,
  diasParaMudanca,
  escolhaDeMesValida,
  fmtMudanca,
  formatarMes,
  gerarIcs,
  janelaDeMeses,
  mesNaJanela,
  mesPermitido,
  passosAtivos,
  quandoPasso,
  resolverPergunta,
  restaurarPasso,
  textoDaAgenda,
  tituloDaMudanca,
  tituloDosDias,
} from "@/src/mudanca/regras"
import { sugerirPerguntaSemApagarRascunho } from "@/src/mudanca/sugestao"
import { temColunasProprias } from "@/src/navegacao/abas"
import { tituloDaPagina } from "@/src/navegacao/titulo"
import { rotaDaGuarda } from "@/src/sessao/guarda"
import { OPCOES_DE_VOCE } from "@/src/voce/opcoes"

function memoria(): Storage {
  const dados = new Map<string, string>()
  return {
    get length() {
      return dados.size
    },
    clear: () => dados.clear(),
    getItem: (chave) => dados.get(chave) ?? null,
    key: (indice) => [...dados.keys()][indice] ?? null,
    removeItem: (chave) => {
      dados.delete(chave)
    },
    setItem: (chave, valor) => {
      dados.set(chave, valor)
    },
  }
}

describe("conteúdo da Minha Mudança", () => {
  it("tem os 9 passos de g1, em ordem por dias, com identificadores estáveis", () => {
    expect(PASSOS).toHaveLength(9)
    const ids = PASSOS.map((passo) => passo.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]{1,40}$/)
    const dias = PASSOS.map((passo) => passo.dias)
    expect(dias).toEqual([...dias].sort((a, b) => a - b))
    expect(dias[0]).toBe(-30)
    expect(dias.at(-1)).toBe(15)
  })

  it("é nacional: nada fixo de Manaus nem conversa de exemplo do protótipo", () => {
    const texto = JSON.stringify(PASSOS) + JSON.stringify(TEXTOS_DA_MUDANCA)
    expect(texto).not.toContain("Manaus")
    expect(JSON.stringify(PASSOS)).not.toContain('"conversa"')
    expect(JSON.stringify(PASSOS)).not.toContain("p3")
    expect(JSON.stringify(PASSOS)).not.toContain("b1")
  })

  it("o título recebe a cidade da sessão e usa o nome padrão sem cidade", () => {
    expect(tituloDaMudanca("Belém")).toBe("Mudança para Belém")
    expect(tituloDaMudanca("  ")).toBe(TEXTOS_DA_MUDANCA.tituloPadrao)
  })

  it("as fases do protótipo cobrem os 9 passos sem sobra", () => {
    const todos = FASES.flatMap((fase) => PASSOS.filter((passo) => fase.pertence(passo.dias)))
    expect(todos).toHaveLength(PASSOS.length)
    expect(FASES.map((fase) => fase.titulo)).toEqual([
      "Antes de chegar",
      "Na primeira semana",
      "No primeiro mês",
    ])
  })
})

function passoPorId(id: string) {
  const passo = PASSOS.find((item) => item.id === id)
  if (passo === undefined) throw new Error(`passo de teste ausente: ${id}`)
  return passo
}

describe("tempo e fases", () => {
  const hoje = new Date(2026, 11, 23)

  it("conta os dias até o mês da chegada e no próprio mês ainda não chegou", () => {
    expect(diasParaMudanca(null, hoje)).toBeNull()
    expect(diasParaMudanca("01/2027", hoje)).toBe(9)
    expect(diasParaMudanca("12/2026", hoje)).toBe(0)
    expect(diasParaMudanca("11/2026", hoje)).toBeLessThan(0)
    expect(diasParaMudanca("31/2026", hoje)).toBeNull()
  })

  it("no mês atual o título diz que chega este mês, não que já chegou", () => {
    expect(tituloDosDias(null)).toBe("Quando você chega?")
    expect(tituloDosDias(1)).toBe("Falta 1 dia")
    expect(tituloDosDias(3)).toBe("Faltam 3 dias")
    expect(tituloDosDias(0)).toBe("Você chega este mês")
    expect(tituloDosDias(-1)).toBe("Você já chegou")
  })

  it("com o mês atual os prazos dos passos seguem a partir de hoje", () => {
    const antes = passoPorId("g1a")
    const depois = passoPorId("g3a")
    expect(quandoPasso(antes, 0)).toBe("Dá para fazer agora")
    expect(quandoPasso(depois, 0)).toBe("Em 2 dias")
    expect(quandoPasso(passoPorId("g1d"), 0)).toBe("Em 2 semanas")
  })

  it("formata o mês por extenso", () => {
    expect(NOMES_MES).toHaveLength(12)
    expect(fmtMudanca("03/2027")).toBe("março de 2027")
    expect(fmtMudanca(null)).toBe("")
    expect(fmtMudanca("13/2027")).toBe("")
  })

  it("usa singular em 1 dia e 1 semana", () => {
    const base = { id: "teste", titulo: "Teste", descricao: "Teste" }
    expect(quandoPasso({ ...base, dias: -1 }, null)).toBe("1 dia antes de chegar")
    expect(quandoPasso({ ...base, dias: 1 }, null)).toBe("1 dia depois de chegar")
    const passo = passoPorId("g1a")
    expect(quandoPasso(passo, 38)).toBe("Em 1 semana")
    expect(quandoPasso(passo, 44)).toBe("Em 2 semanas")
  })

  it("'Dá para fazer agora' substitui o antigo 'Já devia ter feito'", () => {
    const passo = passoPorId("g1a")
    expect(quandoPasso(passo, null)).toBe("30 dias antes de chegar")
    expect(quandoPasso(passo, -30)).toBe("Dá para fazer agora")
    expect(quandoPasso(passo, 30)).toBe("Hoje")
    expect(quandoPasso(passo, 31)).toBe("Em 1 dia")
    expect(quandoPasso(passo, 35)).toBe("Em 5 dias")
    expect(quandoPasso(passo, 60)).toBe("Em 4 semanas")
    expect(JSON.stringify(quandoPasso(passo, -30))).not.toContain("Já devia")
  })

  it("a janela de mês vai de 1 ano atrás a 2 anos à frente", () => {
    expect(mesNaJanela("12/2025", hoje)).toBe(true)
    expect(mesNaJanela("11/2025", hoje)).toBe(false)
    expect(mesNaJanela("12/2028", hoje)).toBe(true)
    expect(mesNaJanela("01/2029", hoje)).toBe(false)
    const janela = janelaDeMeses(hoje)
    expect(janela.minAno).toBe(2025)
    expect(janela.maxAno).toBe(2028)
    expect(mesPermitido(2025, 11, hoje)).toBe(true)
    expect(mesPermitido(2025, 10, hoje)).toBe(false)
    expect(mesPermitido(2028, 11, hoje)).toBe(true)
    expect(mesPermitido(2029, 0, hoje)).toBe(false)
    expect(formatarMes(2027, 2)).toBe("03/2027")
  })

  it("depois de trocar o ano, escolha fora da janela não pode ser salva", () => {
    expect(escolhaDeMesValida(2026, 0, hoje)).toBe(true)
    expect(escolhaDeMesValida(2025, 0, hoje)).toBe(false)
    expect(ajustarEscolhaAoAno(2025, 0, hoje)).toBeNull()
    expect(ajustarEscolhaAoAno(2025, 11, hoje)).toBe(11)
    expect(escolhaDeMesValida(2028, null, hoje)).toBe(false)
  })
})

describe("estado otimista dos passos", () => {
  const vazio = { mes: null, feitos: [], dispensados: [] }
  it("aplica marcar, desmarcar, dispensar e restaurar sem duplicar", () => {
    const marcado = aplicarPasso(vazio, "g1a", "feito")
    expect(marcado.feitos).toEqual(["g1a"])
    expect(aplicarPasso(marcado, "g1a", "feito")).toBe(marcado)
    const dispensado = aplicarPasso(marcado, "g1a", "dispensado")
    expect(dispensado.feitos).toEqual([])
    expect(dispensado.dispensados).toEqual(["g1a"])
    expect(aplicarPasso(dispensado, "g1a", "dispensado")).toBe(dispensado)
    const restaurado = aplicarPasso(dispensado, "g1a", "a-fazer")
    expect(restaurado).toEqual(vazio)
    expect(aplicarPasso(restaurado, "g1a", "a-fazer")).toBe(restaurado)
    expect(aplicarPasso(vazio, "Passo!", "feito")).toBe(vazio)
  })

  it("restaurar só o passo que falhou preserva as outras marcas em voo", () => {
    const antes = { feito: false, dispensado: false }
    const atual = { mes: "03/2027", feitos: ["g1a", "g1b"], dispensados: ["g1c"] }
    expect(restaurarPasso(atual, "g1b", antes)).toEqual({
      mes: "03/2027",
      feitos: ["g1a"],
      dispensados: ["g1c"],
    })
    expect(restaurarPasso(atual, "g1b", { feito: false, dispensado: true })).toEqual({
      mes: "03/2027",
      feitos: ["g1a"],
      dispensados: ["g1c", "g1b"],
    })
  })

  it("os ativos deixam os dispensados de fora, em ordem de dias", () => {
    const ativos = passosAtivos(["g1a", "g2b"])
    expect(ativos).toHaveLength(7)
    expect(ativos.some((passo) => passo.id === "g1a" || passo.id === "g2b")).toBe(false)
    expect(ativos.map((passo) => passo.dias)).toEqual([-20, -3, -2, 2, 3, 10, 15])
  })
})

describe("agenda", () => {
  const agora = new Date(2027, 0, 15, 12, 0, 0)

  it("a base é o primeiro dia do mês da chegada; sem mês não há data", () => {
    expect(baseDaAgenda("03/2027")).toEqual(new Date(2027, 2, 1))
    expect(baseDaAgenda(null)).toBeNull()
    expect(baseDaAgenda("31/2027")).toBeNull()
    expect(datasDaAgenda(passosAtivos([]), null, agora)).toEqual([])
  })

  it("datas e texto saem em ordem e com a data por extenso", () => {
    const passos = passosAtivos([])
    const datas = datasDaAgenda(passos, "03/2027", agora)
    expect(datas).toHaveLength(9)
    const primeira = datas[0]
    if (primeira === undefined) throw new Error("primeira data ausente")
    expect(dataPorExtenso(primeira.data)).toMatch(/^[A-ZÁÉÍÓÚ]/)
    expect(primeira.data.getMonth()).toBe(0)
    const texto = textoDaAgenda("Mudança para Belém", passos, "03/2027", agora)
    expect(texto.split("\n")[0]).toBe("Agenda · Mudança para Belém")
    expect(texto).toContain(": Fechar o frete e a descarga")
    expect(texto).not.toContain("Manaus")
  })

  it("sem mês não inventa datas e o .ics ignora passos com data já passada", () => {
    const passos = passosAtivos([])
    const hoje = new Date(2026, 10, 10, 12, 0, 0)
    expect(datasDaAgenda(passos, null, hoje)).toEqual([])
    expect(gerarIcs({ titulo: "Mudança para Belém", passos, mes: null, agora: hoje })).toBe("")
    expect(textoDaAgenda("Mudança para Belém", passos, null, hoje)).toBe("")

    const datas = datasDaAgenda(passos, "11/2026", hoje)
    expect(datas.map(({ passo }) => passo.id)).toEqual(["g2c", "g1d"])
    const ics = gerarIcs({ titulo: "Mudança para Belém", passos, mes: "11/2026", agora: hoje })
    expect(ics).toContain("UID:bivaque-mudanca-g2c@bivaque.invalid")
    expect(ics).toContain("UID:bivaque-mudanca-g1d@bivaque.invalid")
    expect(ics).not.toContain("bivaque-mudanca-g1a@")
    expect(ics).not.toContain("bivaque-mudanca-g3a@")
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    const texto = textoDaAgenda("Mudança para Belém", passos, "11/2026", hoje)
    expect(texto).toContain("Combinar a condução escolar")
    expect(texto).not.toContain("Fechar o frete e a descarga")
  })

  it("o .ics é RFC 5545, sem .local no UID e com linhas de até 75 octetos", () => {
    const passos = passosAtivos([])
    const ics = gerarIcs({ titulo: "Mudança para Belém", passos, mes: "03/2027", agora })
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true)
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true)
    expect(ics).toContain("VERSION:2.0")
    expect(ics).toContain("BEGIN:VEVENT")
    expect(ics).toContain("UID:bivaque-mudanca-g1a@bivaque.invalid")
    expect(ics).not.toContain("@bivaque.local")
    expect(ics).not.toContain(".local")
    expect(ics).toContain("DTSTART;VALUE=DATE:")
    expect(ics).toContain("DTEND;VALUE=DATE:")
    expect(ics).toContain("SUMMARY:Fechar o frete e a descarga")
    for (const linha of ics.split("\r\n")) {
      expect(new TextEncoder().encode(linha).length).toBeLessThanOrEqual(75)
    }
  })

  it("a pergunta sugerida troca {lugar} pelo bairro ou por casa", () => {
    const template = passoPorId("g2b").pergunta
    if (template === undefined) throw new Error("pergunta de teste ausente")
    expect(resolverPergunta(template, "Centro")).toBe("Que escola vocês indicam perto de Centro?")
    expect(resolverPergunta(template, null)).toBe("Que escola vocês indicam perto de casa?")
    expect(resolverPergunta(template, "   ")).toBe("Que escola vocês indicam perto de casa?")
  })
})

describe("perguntar às famílias sem apagar rascunho", () => {
  it("grava o texto sugerido quando o rascunho está vazio", () => {
    const armazenamento = memoria()
    expect(
      sugerirPerguntaSemApagarRascunho("conta-a", "Que escola vocês indicam?", armazenamento),
    ).toBe(true)
    const salvo = JSON.parse(
      armazenamento.getItem("bivaque:perguntar:conta-a") ?? "null",
    ) as Record<string, unknown>
    expect(salvo["titulo"]).toBe("Que escola vocês indicam?")
    expect(salvo["texto"]).toBe("")
  })

  it("não apaga o rascunho que a pessoa já tem", () => {
    const armazenamento = memoria()
    armazenamento.setItem(
      "bivaque:perguntar:conta-a",
      JSON.stringify({ titulo: "Minha pergunta", texto: "detalhe", topico: "outros" }),
    )
    expect(sugerirPerguntaSemApagarRascunho("conta-a", "Outra sugerida", armazenamento)).toBe(false)
    const salvo = JSON.parse(
      armazenamento.getItem("bivaque:perguntar:conta-a") ?? "null",
    ) as Record<string, unknown>
    expect(salvo["titulo"]).toBe("Minha pergunta")
    expect(salvo["texto"]).toBe("detalhe")
  })

  it("troca uma sugestão nossa que a pessoa ainda não editou, com qualquer bairro", () => {
    const armazenamento = memoria()
    sugerirPerguntaSemApagarRascunho(
      "conta-a",
      "Que escola vocês indicam perto de Centro?",
      armazenamento,
    )
    expect(
      sugerirPerguntaSemApagarRascunho(
        "conta-a",
        "Qual padaria, mercado e farmácia vocês indicam perto de casa?",
        armazenamento,
      ),
    ).toBe(true)
    const salvo = JSON.parse(
      armazenamento.getItem("bivaque:perguntar:conta-a") ?? "null",
    ) as Record<string, unknown>
    expect(salvo["titulo"]).toBe("Qual padaria, mercado e farmácia vocês indicam perto de casa?")
    expect(salvo["texto"]).toBe("")
  })

  it("nunca troca o que a pessoa escreveu, mesmo com texto vazio", () => {
    const armazenamento = memoria()
    armazenamento.setItem(
      "bivaque:perguntar:conta-a",
      JSON.stringify({ titulo: "Minha pergunta", texto: "", topico: "outros" }),
    )
    expect(sugerirPerguntaSemApagarRascunho("conta-a", "Outra sugerida", armazenamento)).toBe(false)
    armazenamento.setItem(
      "bivaque:perguntar:conta-a",
      JSON.stringify({
        titulo: "Que escola vocês indicam perto de Centro?",
        texto: "Quero saber da rotina da tarde.",
        topico: "outros",
      }),
    )
    expect(sugerirPerguntaSemApagarRascunho("conta-a", "Outra sugerida", armazenamento)).toBe(false)
    const salvo = JSON.parse(
      armazenamento.getItem("bivaque:perguntar:conta-a") ?? "null",
    ) as Record<string, unknown>
    expect(salvo["texto"]).toBe("Quero saber da rotina da tarde.")
  })

  it("cada conta tem o seu rascunho", () => {
    const armazenamento = memoria()
    sugerirPerguntaSemApagarRascunho("conta-a", "Sugestão A", armazenamento)
    expect(armazenamento.getItem("bivaque:perguntar:conta-b")).toBeNull()
  })
})

describe("entrada e rota da Minha Mudança", () => {
  it("a rota /mudanca está no catálogo, sob demanda e sem aba nova", () => {
    const rota = rotaPorNome("mudanca")
    expect(rota?.caminho).toBe("/mudanca")
    expect(rota?.titulo).toBe("Minha mudança")
    expect(rota?.dono).toBe("voce")
    expect(rota?.pai).toBe("voce")
    expect(tituloDaPagina("/mudanca")).toBe("Minha mudança · Bivaque")
    expect(temColunasProprias("/mudanca")).toBe(true)
    expect(rotaDaGuarda("/mudanca")).toBe("mudanca")
  })

  it("o Você tem a opção Minha mudança apontando para /mudanca", () => {
    const opcao = OPCOES_DE_VOCE.find((item) => item.id === "mudanca")
    expect(opcao).toMatchObject({
      href: "/mudanca",
      titulo: "Minha mudança",
      icone: "local_shipping",
    })
  })
})
