import { QueryClient } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { MinhaFicha, Negocio } from "@/lib/dados/negocios"
import {
  criarReleituraUnica,
  executarComGuarda,
  fotoCriadaNaRecarga,
  mensagemDaFalha,
  semRedeNaConsulta,
  servicoCriadoNaRecarga,
} from "@/src/meu-negocio/acoes"
import {
  atualizarFichaNoCache,
  chaveDaContaDoNegocio,
  chaveDaMinhaFicha,
  guardarContaNoCache,
  lerFichaDoCache,
} from "@/src/meu-negocio/consulta"
import { acompanharEnvio, enviandoNaChave, marcarEnvio } from "@/src/meu-negocio/envio"
import {
  acaoAoAbrirParte,
  acaoAoAbrirPrevia,
  acaoAoCriar,
  acaoAoFechar,
  acaoDaSeta,
  lerEstadoDaPagina,
  veioDeDentro,
} from "@/src/meu-negocio/navegacao"
import {
  descartaTelefoneAoFechar,
  erroDoHorario,
  erroDoTelefone,
  errosDaFicha,
  errosDoServico,
  partePreenchida,
  partesDaConta,
  primeiraParteFaltando,
  progressoDaPagina,
  resumoDaParte,
  telefoneE164,
} from "@/src/meu-negocio/partes"
import { montarPrevia } from "@/src/meu-negocio/previa"
import {
  acompanharRascunhos,
  apagarRascunhoDaParte,
  apagarRascunhoSeAindaFor,
  guardarRascunhoDaParte,
  lerRascunhos,
  limparRascunhos,
  rascunhoDaParte,
  rascunhosIguais,
  temRascunho,
} from "@/src/meu-negocio/rascunho"
import { diaISO } from "@/src/negocios/atendimento"
import { criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { fixarEscopoDaConta } from "@/src/sessao/cache"
import { PreviaDaFicha } from "@/src/telas/negocios/Ficha"

const CATEGORIAS = [
  { id: "alimentacao", nome: "Alimentação" },
  { id: "beleza", nome: "Beleza" },
] as const

function ficha(partes: Partial<MinhaFicha> = {}): MinhaFicha {
  return {
    id: "10000000-0000-4000-8000-000000000001",
    nome: "Marmitas da Ju",
    categoria: "alimentacao",
    categoriaNome: "Alimentação",
    descricao: "Comida caseira feita na hora.",
    servicos: [{ id: "s1", titulo: "Marmita completa", descricao: null, precoCentavos: 2590 }],
    fotos: [{ id: "f1", url: "https://exemplo/foto.jpg", legenda: "Prato do dia" }],
    horario: "Segunda a sexta, das 8h às 18h",
    bairros: ["Centro", "Flores"],
    modos: ["entrega", "encomenda"],
    pagamentos: ["pix"],
    pausa: null,
    ...partes,
  }
}

const VAZIA = ficha({
  descricao: null,
  servicos: [],
  fotos: [],
  horario: null,
  bairros: [],
  modos: [],
  pagamentos: [],
})

const CONTA = "a".repeat(32)
const OUTRA_CONTA = "b".repeat(32)

describe("partes de Meu negócio", () => {
  it("a conta de membro não vê alcance; a de prestador vê; a ordem é a da lista", () => {
    expect(partesDaConta("membro").map((parte) => parte.id)).toEqual([
      "telefone",
      "ferias",
      "fotos",
      "servicos",
      "horario",
      "bairros",
      "atendimento",
      "pagamento",
      "ficha",
    ])
    expect(partesDaConta("prestador").map((parte) => parte.id)).toEqual([
      "telefone",
      "ferias",
      "alcance",
      "fotos",
      "servicos",
      "horario",
      "bairros",
      "atendimento",
      "pagamento",
      "ficha",
    ])
    expect(partesDaConta(undefined).map((parte) => parte.id)).not.toContain("alcance")
  })

  it("o progresso conta só o conteúdo da página e diz qual parte falta", () => {
    expect(progressoDaPagina(VAZIA)).toEqual({ feitos: 0, total: 7 })
    expect(primeiraParteFaltando(VAZIA)?.id).toBe("fotos")
    expect(progressoDaPagina(ficha())).toEqual({ feitos: 7, total: 7 })
    expect(primeiraParteFaltando(ficha())).toBeUndefined()
    expect(partePreenchida("ficha", VAZIA)).toBe(false)
    expect(partePreenchida("fotos", VAZIA)).toBe(false)
    expect(partePreenchida("fotos", ficha())).toBe(true)
  })

  it("o resumo da parte fala o que já existe e fica vazio quando falta", () => {
    expect(resumoDaParte("ficha", ficha())).toBe("Comida caseira feita na hora.")
    expect(resumoDaParte("atendimento", ficha())).toBe("Faz entrega e mais 1")
    expect(resumoDaParte("atendimento", VAZIA)).toBe("")
    expect(resumoDaParte("pagamento", ficha({ pagamentos: ["pix", "dinheiro", "debito"] }))).toBe(
      "Pix, Dinheiro e Cartão de débito",
    )
    expect(resumoDaParte("pagamento", VAZIA)).toBe("")
    expect(resumoDaParte("ferias", ficha())).toBe("Avise as famílias quando for viajar")
    expect(resumoDaParte("ferias", ficha({ pausa: { hoje: false, voltaEm: "2027-01-10" } }))).toBe(
      "Você volta em 10 de janeiro",
    )
    expect(resumoDaParte("servicos", ficha())).toBe("Marmita completa")
    expect(
      resumoDaParte(
        "servicos",
        ficha({
          servicos: [
            { id: "s1", titulo: "Marmita", descricao: null, precoCentavos: null },
            { id: "s2", titulo: "Doce", descricao: null, precoCentavos: null },
          ],
        }),
      ),
    ).toBe("Marmita e mais 1")
    expect(resumoDaParte("fotos", ficha())).toBe("1 foto")
    expect(resumoDaParte("fotos", VAZIA)).toBe("")
    expect(resumoDaParte("horario", ficha())).toBe("Segunda a sexta, das 8h às 18h")
    expect(resumoDaParte("bairros", ficha())).toBe("Centro e mais 1")
    expect(resumoDaParte("bairros", VAZIA)).toBe("")
  })

  it("telefone e alcance usam o que a conta e o atendimento devolvem", () => {
    const complemento = {
      conta: {
        email: null,
        temFicha: true,
        telefone: "+5592988887777",
        telefonePublico: true,
      },
      atendimento: {
        temFicha: true,
        alcanceAtivo: true,
        comunidade: "Vizinhança",
        cidade: "Manaus, AM",
      },
    }
    expect(partePreenchida("telefone", ficha(), complemento)).toBe(true)
    expect(resumoDaParte("telefone", ficha(), complemento)).toBe("(92) 98888-7777 · público")
    expect(
      resumoDaParte("telefone", ficha(), {
        conta: { ...complemento.conta, telefonePublico: false },
      }),
    ).toBe("(92) 98888-7777 · privado")
    expect(resumoDaParte("telefone", ficha(), {})).toBe("")
    expect(partePreenchida("alcance", ficha(), complemento)).toBe(true)
    expect(resumoDaParte("alcance", ficha(), complemento)).toBe("Sua página aparece na busca")
    expect(
      resumoDaParte("alcance", ficha(), {
        atendimento: { ...complemento.atendimento, alcanceAtivo: false },
      }),
    ).toBe("Sua página está fora da busca")
  })
})

describe("validação das partes", () => {
  it("ficha: nome 2–80, categoria da lista e descrição até 800", () => {
    expect(
      errosDaFicha({ nome: "Padaria", categoria: "alimentacao", descricao: "" }, CATEGORIAS),
    ).toEqual({})
    expect(
      errosDaFicha({ nome: "P", categoria: "alimentacao", descricao: "" }, CATEGORIAS).nome,
    ).toContain("2 e 80")
    expect(
      errosDaFicha({ nome: "x".repeat(81), categoria: "alimentacao", descricao: "" }, CATEGORIAS)
        .nome,
    ).toContain("2 e 80")
    expect(
      errosDaFicha({ nome: "Padaria", categoria: "", descricao: "" }, CATEGORIAS).categoria,
    ).toBe("Escolha uma categoria.")
    expect(
      errosDaFicha({ nome: "Padaria", categoria: "inventada", descricao: "" }, CATEGORIAS)
        .categoria,
    ).toBe("Escolha uma categoria da lista.")
    expect(
      errosDaFicha(
        { nome: "Padaria", categoria: "alimentacao", descricao: "x".repeat(801) },
        CATEGORIAS,
      ).descricao,
    ).toContain("800")
  })

  it("serviço: título 2–120, descrição até 600 e preço em reais ou vazio", () => {
    expect(errosDoServico({ titulo: "Marmita", descricao: "", preco: "" })).toEqual({})
    expect(errosDoServico({ titulo: "Marmita", descricao: "", preco: "25,90" })).toEqual({})
    expect(errosDoServico({ titulo: "M", descricao: "", preco: "" }).titulo).toContain("2 e 120")
    expect(errosDoServico({ titulo: "x".repeat(121), descricao: "", preco: "" }).titulo).toContain(
      "2 e 120",
    )
    expect(
      errosDoServico({ titulo: "Marmita", descricao: "x".repeat(601), preco: "" }).descricao,
    ).toContain("600")
    expect(errosDoServico({ titulo: "Marmita", descricao: "", preco: "abc" }).preco).toBeDefined()
  })

  it("horário até 240 e telefone brasileiro válido (ou vazio para tirar)", () => {
    expect(erroDoHorario("")).toBeNull()
    expect(erroDoHorario("x".repeat(240))).toBeNull()
    expect(erroDoHorario("x".repeat(241))).toContain("240")
    expect(erroDoTelefone("")).toBeNull()
    expect(erroDoTelefone("(92) 98888-7777")).toBeNull()
    expect(erroDoTelefone("92 3222-1111")).toBeNull()
    expect(erroDoTelefone("0800 123 4567")).toBeNull()
    expect(erroDoTelefone("123")).toContain("DDD")
    expect(erroDoTelefone("telefone")).toContain("DDD")
  })

  it("E.164: normaliza celular, fixo e 0800 e recusa o resto", () => {
    expect(telefoneE164("(92) 98888-7777")).toBe("+5592988887777")
    expect(telefoneE164("+55 92 98888-7777")).toBe("+5592988887777")
    expect(telefoneE164("5592988887777")).toBe("+5592988887777")
    expect(telefoneE164("92 3222-1111")).toBe("+559232221111")
    expect(telefoneE164("0800 123 4567")).toBe("+558001234567")
    expect(telefoneE164("123")).toBeNull()
    expect(telefoneE164("")).toBeNull()
    expect(telefoneE164(null)).toBeNull()
  })
})

describe("rascunho por parte e por conta", () => {
  it("guarda por conta, apaga ao pedir e limpa só a conta que saiu", () => {
    limparRascunhos(CONTA)
    limparRascunhos(OUTRA_CONTA)
    guardarRascunhoDaParte(CONTA, "horario", { tipo: "horario", texto: "Só sábado" })
    guardarRascunhoDaParte(OUTRA_CONTA, "horario", { tipo: "horario", texto: "Outra" })
    expect(rascunhoDaParte(lerRascunhos(CONTA), "horario")?.texto).toBe("Só sábado")
    expect(rascunhoDaParte(lerRascunhos(OUTRA_CONTA), "horario")?.texto).toBe("Outra")
    expect(lerRascunhos("c".repeat(32))).toEqual({})
    apagarRascunhoDaParte(CONTA, "horario")
    expect(temRascunho(lerRascunhos(CONTA))).toBe(false)
    expect(lerRascunhos(OUTRA_CONTA)).not.toEqual({})
    limparRascunhos(OUTRA_CONTA)
    expect(lerRascunhos(OUTRA_CONTA)).toEqual({})
  })

  it("o rascunho do telefone nunca guarda o número", () => {
    const rascunho = guardarRascunhoDaParte(CONTA, "telefone", {
      tipo: "telefone",
      publico: true,
    })
    expect(Object.keys(rascunho.telefone ?? {}).sort()).toEqual(["publico", "tipo"])
    expect(JSON.stringify(lerRascunhos(CONTA))).not.toContain("98888")
    limparRascunhos(CONTA)
  })

  it("não entrega um rascunho de tipo trocado", () => {
    const rascunhos = {
      horario: { tipo: "servicos", novoTitulo: "x" },
    } as unknown as Parameters<typeof rascunhoDaParte>[0]
    expect(rascunhoDaParte(rascunhos, "horario")).toBeUndefined()
  })
})

describe("prévia com o que ainda não foi salvo", () => {
  it("sem rascunho, replica a ficha salva e diz que está salvo", () => {
    const { negocio, aindaNaoSalvo } = montarPrevia({ ficha: ficha(), categorias: CATEGORIAS })
    expect(aindaNaoSalvo).toBe(false)
    expect(negocio.nome).toBe("Marmitas da Ju")
    expect(negocio.servicos[0]?.titulo).toBe("Marmita completa")
    expect(negocio.horario).toBe("Segunda a sexta, das 8h às 18h")
    expect(negocio.bairros).toEqual(["Centro", "Flores"])
    expect(negocio.fotos[0]?.url).toBe("https://exemplo/foto.jpg")
    expect(negocio.telefone).toBeNull()
  })

  it("o que está digitado em cada parte aparece na prévia com o aviso", () => {
    const rascunhos = {
      ficha: {
        tipo: "ficha" as const,
        nome: "Marmitas da Bel",
        categoria: "beleza",
        descricao: "Unhas",
      },
      servicos: {
        tipo: "servicos" as const,
        novoTitulo: "Corte",
        novaDescricao: "Tesoura",
        novoPreco: "45,00",
        precoEditando: { id: "s1", texto: "30,00" },
      },
      fotos: {
        tipo: "fotos" as const,
        nova: { dataUrl: "data:image/png;base64,AAAA", legenda: "Nova foto" },
        legendaEditando: { id: "f1", texto: "Legenda nova" },
      },
      horario: { tipo: "horario" as const, texto: "Sábado de manhã" },
      bairros: { tipo: "bairros" as const, texto: "Centro, Flores, Centro" },
      atendimento: { tipo: "atendimento" as const, modos: ["garantia"] },
      pagamento: { tipo: "pagamento" as const, formas: ["dinheiro"] },
      ferias: { tipo: "ferias" as const, volta: diaISO(3) },
    }
    const { negocio, aindaNaoSalvo } = montarPrevia({
      ficha: ficha({ fotos: [] }),
      categorias: CATEGORIAS,
      rascunhos,
    })
    expect(aindaNaoSalvo).toBe(true)
    expect(negocio.nome).toBe("Marmitas da Bel")
    expect(negocio.categoria).toBe("beleza")
    expect(negocio.categoriaNome).toBe("Beleza")
    expect(negocio.descricao).toBe("Unhas")
    expect(negocio.servicos).toEqual([
      { id: "s1", titulo: "Marmita completa", descricao: null, precoCentavos: 3000 },
      { id: "rascunho-servico", titulo: "Corte", descricao: "Tesoura", precoCentavos: 4500 },
    ])
    expect(negocio.fotos[0]?.url).toBe("data:image/png;base64,AAAA")
    expect(negocio.fotos[0]?.descricao).toBe("Nova foto")
    expect(negocio.horario).toBe("Sábado de manhã")
    expect(negocio.bairros).toEqual(["Centro", "Flores"])
    expect(negocio.modos).toEqual(["garantia"])
    expect(negocio.pagamentos).toEqual(["dinheiro"])
    expect(negocio.pausa).toEqual({ hoje: false, voltaEm: diaISO(3) })
  })

  it("dia de volta que não vale (hoje, vazio) não vira aviso na prévia", () => {
    for (const volta of ["", diaISO(0), diaISO(181)]) {
      const { negocio } = montarPrevia({
        ficha: ficha(),
        categorias: CATEGORIAS,
        rascunhos: { ferias: { tipo: "ferias", volta } },
      })
      expect(negocio.pausa, volta).toBeUndefined()
    }
  })

  it("preço inválido em rascunho vira “sob consulta”, nunca zero", () => {
    const { negocio } = montarPrevia({
      ficha: ficha({ servicos: [] }),
      categorias: CATEGORIAS,
      rascunhos: {
        servicos: {
          tipo: "servicos",
          novoTitulo: "Corte",
          novaDescricao: "",
          novoPreco: "abc",
          precoEditando: null,
        },
      },
    })
    expect(negocio.servicos[0]?.precoCentavos).toBeNull()
  })

  it("a legenda editada aparece e a foto pública só sai quando o telefone é público", () => {
    const conta = {
      email: null,
      temFicha: true,
      telefone: "+5592988887777",
      telefonePublico: false,
    }
    const privado = montarPrevia({
      ficha: ficha(),
      categorias: CATEGORIAS,
      conta,
      rascunhos: {
        fotos: {
          tipo: "fotos",
          nova: null,
          legendaEditando: { id: "f1", texto: "Novo prato" },
        },
      },
    })
    expect(privado.negocio.fotos[0]?.descricao).toBe("Novo prato")
    expect(privado.negocio.telefone).toBeNull()
    const publico = montarPrevia({
      ficha: ficha(),
      categorias: CATEGORIAS,
      conta: { ...conta, telefonePublico: true },
      rascunhos: { telefone: { tipo: "telefone", publico: false } },
    })
    expect(publico.negocio.telefone).toBeNull()
    const digitado = montarPrevia({
      ficha: ficha(),
      categorias: CATEGORIAS,
      conta: { ...conta, telefonePublico: true },
      telefoneDigitado: "(92) 97777-6666",
    })
    expect(digitado.negocio.telefone).toBe("+5592977776666")
    expect(digitado.aindaNaoSalvo).toBe(true)
    const virouPublico = montarPrevia({
      ficha: ficha(),
      categorias: CATEGORIAS,
      conta,
      rascunhos: { telefone: { tipo: "telefone", publico: true } },
    })
    expect(virouPublico.negocio.telefone).toBe("+5592988887777")
    expect(virouPublico.aindaNaoSalvo).toBe(true)
    const invalido = montarPrevia({
      ficha: ficha(),
      categorias: CATEGORIAS,
      conta: { ...conta, telefonePublico: true },
      telefoneDigitado: "123",
    })
    expect(invalido.negocio.telefone).toBeNull()
  })

  it("montar a prévia não dispara leitura nenhuma", () => {
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    montarPrevia({ ficha: ficha(), categorias: CATEGORIAS })
    expect(fetch).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})

describe("envio único e mensagem de falha", () => {
  it("o toque duplo executa a escrita uma vez só", async () => {
    const guarda = criarGuardaDeEnvio("teste-meu-negocio")
    let resolver: (valor: string) => void = () => {}
    const fazer = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolver = resolve
        }),
    )
    const primeiro = executarComGuarda(guarda, "servico", fazer)
    const segundo = await executarComGuarda(guarda, "servico", fazer)
    expect(segundo).toEqual({ tipo: "ignorado" })
    expect(fazer).toHaveBeenCalledTimes(1)
    resolver("ok")
    expect(await primeiro).toEqual({ tipo: "enviado", valor: "ok" })
    expect(fazer).toHaveBeenCalledTimes(1)
  })

  it("a falha vira mensagem sem inventar texto técnico", async () => {
    const guarda = criarGuardaDeEnvio("teste-falha")
    const resultado = await executarComGuarda(guarda, "foto", async () => {
      throw new FalhaDaApi("indisponivel", 503, "escrita-indisponivel")
    })
    expect(resultado).toEqual({
      tipo: "falha",
      mensagem: "O serviço está indisponível agora. Tente de novo em instantes.",
      falha: expect.any(FalhaDaApi),
    })
    expect(
      mensagemDaFalha(
        new FalhaDaApi("invalido", 400, null, "A legenda passa de 120 caracteres."),
        "legenda",
      ),
    ).toBe("A legenda passa de 120 caracteres.")
    expect(mensagemDaFalha(new FalhaDaApi("rede", 0), "ficha")).toContain("Sem conexão")
    expect(mensagemDaFalha(new FalhaDaApi("sem-sessao", 401), "ficha")).toContain("Entre de novo")
    expect(
      mensagemDaFalha(new FalhaDaApi("recusado", 403, "nivel-dois-necessario"), "ficha"),
    ).toContain("verificação de documento")
    expect(
      mensagemDaFalha(
        new FalhaDaApi(
          "recusado",
          403,
          "sem-permissao",
          "Esta conta não edita o contato do negócio.",
        ),
        "telefone",
      ),
    ).toBe("Esta conta não edita o contato do negócio.")
    expect(mensagemDaFalha(new Error("segredo"), "ficha")).not.toContain("segredo")
  })
})

describe("página do negócio em modo de prévia", () => {
  const negocio: Negocio = {
    id: "n1",
    nome: "Marmitas da Ju",
    categoria: "alimentacao",
    categoriaNome: "Alimentação",
    descricao: "Comida caseira feita na hora.",
    reivindicado: true,
    indicacoes: 0,
    cidade: "",
    salvo: false,
    instagram: null,
    linkExterno: null,
    telefone: null,
    telefoneSecundario: null,
    podePedir: false,
    servicos: [{ id: "s1", titulo: "Marmita completa", descricao: null, precoCentavos: 2590 }],
    horario: "Segunda a sexta",
    bairros: ["Centro"],
    modos: ["entrega", "encomenda"],
    pagamentos: ["pix"],
    fotos: [],
  }

  it("mostra o conteúdo da página sem ação de ficha comum e sem leitura", () => {
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    const html = renderToStaticMarkup(createElement(PreviaDaFicha, { negocio }))
    expect(html).toContain("Marmitas da Ju")
    expect(html).toContain("Comida caseira feita na hora.")
    expect(html).toContain("O que faz")
    expect(html).toContain("Marmita completa")
    expect(html).toContain("R$ 25,90")
    expect(html).toContain("Onde e quando")
    expect(html).toContain("Horário de atendimento")
    expect(html).toContain("Bairros atendidos")
    expect(html.indexOf("O que faz")).toBeLessThan(html.indexOf("Onde e quando"))
    expect(html.indexOf("Onde e quando")).toBeLessThan(html.indexOf("Falar com o negócio"))
    expect(html).toContain("Falar com o negócio")
    expect(html).toContain("Este negócio ainda não informou telefone.")
    for (const proibido of [
      "É meu negócio",
      "Corrigir informação",
      "Pedir remoção",
      "Copiar telefone",
      "Chamar no WhatsApp",
      "Ligar para o negócio",
      "Voltar para os negócios",
      "Indicar",
      "Denunciar",
      "Força",
      "vila militar",
    ]) {
      expect(html).not.toContain(proibido)
    }
    expect(fetch).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it("só mostra o telefone público, como texto, sem botão de contato", () => {
    const html = renderToStaticMarkup(
      createElement(PreviaDaFicha, { negocio: { ...negocio, telefone: "+5592988887777" } }),
    )
    expect(html).toContain("(92) 98888-7777")
    expect(html).toContain("As famílias podem chamar neste número pelo WhatsApp.")
    expect(html).not.toContain("<button")
  })

  it("conta pendente ou falha não vira “não informou telefone” na prévia", () => {
    const pendente = montarPrevia({
      ficha: ficha(),
      categorias: CATEGORIAS,
      estadoDoContato: "carregando",
    })
    expect(pendente.estadoDoContato).toBe("carregando")
    const htmlPendente = renderToStaticMarkup(
      createElement(PreviaDaFicha, {
        negocio: pendente.negocio,
        estadoDoContato: "carregando",
      }),
    )
    expect(htmlPendente).toContain("Carregando o contato...")
    expect(htmlPendente).not.toContain("ainda não informou telefone")

    const htmlFalha = renderToStaticMarkup(
      createElement(PreviaDaFicha, {
        negocio: negocio,
        estadoDoContato: "indisponivel",
      }),
    )
    expect(htmlFalha).toContain("Não foi possível mostrar o contato agora.")
    expect(htmlFalha).not.toContain("ainda não informou telefone")
  })
})

describe("F07 — navegação pela URL", () => {
  it("da busca pelo próprio negócio ao cadastro empilha, e a seta volta à busca", () => {
    expect(lerEstadoDaPagina("?novo=1", [])).toEqual({ parte: null, previa: false, novo: true })
    expect(acaoAoCriar()).toEqual({
      tipo: "navegar",
      href: "/meu-negocio?novo=1",
      replace: false,
      dentroDeMeuNegocio: true,
    })
    const criando = { parte: null, previa: false, novo: true }
    expect(acaoDaSeta(criando, { dentroDeMeuNegocio: true }, true)).toEqual({ tipo: "voltar" })
    expect(acaoDaSeta(criando, {}, true)).toMatchObject({ href: "/meu-negocio", replace: true })
  })

  it("lê ?parte= e ?previa=1 e ignora parte desconhecida", () => {
    const partes = ["ficha", "servicos", "horario"] as const
    expect(lerEstadoDaPagina("?parte=servicos", partes)).toEqual({
      parte: "servicos",
      previa: false,
      novo: false,
    })
    expect(lerEstadoDaPagina("?previa=1", partes)).toEqual({
      parte: null,
      previa: true,
      novo: false,
    })
    expect(lerEstadoDaPagina("?parte=inventada", partes)).toEqual({
      parte: null,
      previa: false,
      novo: false,
    })
    expect(lerEstadoDaPagina("", partes)).toEqual({ parte: null, previa: false, novo: false })
  })

  it("abrir empilha, trocar substitui e fechar usa o histórico quando veio de dentro", () => {
    expect(veioDeDentro(undefined)).toBe(false)
    expect(veioDeDentro({ dentroDeMeuNegocio: true })).toBe(true)
    expect(
      acaoAoAbrirParte("servicos", { parte: null, previa: false, novo: false }, undefined),
    ).toEqual({
      tipo: "navegar",
      href: "/meu-negocio?parte=servicos",
      replace: false,
      dentroDeMeuNegocio: true,
    })
    expect(
      acaoAoAbrirParte(
        "fotos",
        { parte: "servicos", previa: false, novo: false },
        { dentroDeMeuNegocio: true },
      ),
    ).toEqual({
      tipo: "navegar",
      href: "/meu-negocio?parte=fotos",
      replace: true,
      dentroDeMeuNegocio: true,
    })
    expect(
      acaoAoAbrirParte("fotos", { parte: "servicos", previa: false, novo: false }, undefined),
    ).toMatchObject({ replace: true, dentroDeMeuNegocio: false })
    expect(acaoAoAbrirPrevia({ parte: null, previa: false, novo: false }, undefined)).toEqual({
      tipo: "navegar",
      href: "/meu-negocio?previa=1",
      replace: false,
      dentroDeMeuNegocio: true,
    })
    expect(
      acaoAoAbrirPrevia({ parte: "fotos", previa: false, novo: false }, undefined),
    ).toMatchObject({
      href: "/meu-negocio?previa=1",
      replace: true,
      dentroDeMeuNegocio: false,
    })
    expect(acaoAoFechar({ dentroDeMeuNegocio: true }, true)).toEqual({ tipo: "voltar" })
    expect(acaoAoFechar(undefined, true)).toEqual({
      tipo: "navegar",
      href: "/meu-negocio",
      replace: true,
      dentroDeMeuNegocio: false,
    })
    expect(acaoAoFechar({ dentroDeMeuNegocio: true }, false)).toEqual({
      tipo: "navegar",
      href: "/meu-negocio",
      replace: true,
      dentroDeMeuNegocio: false,
    })
  })

  it("a seta volta à origem pelo histórico ou substitui por /voce em link direto", () => {
    expect(acaoDaSeta({ parte: null, previa: false, novo: false }, undefined, true)).toEqual({
      tipo: "voltar",
    })
    expect(acaoDaSeta({ parte: null, previa: false, novo: false }, undefined, false)).toEqual({
      tipo: "navegar",
      href: "/voce",
      replace: true,
      dentroDeMeuNegocio: false,
    })
    expect(
      acaoDaSeta(
        { parte: "fotos", previa: false, novo: false },
        { dentroDeMeuNegocio: true },
        true,
      ),
    ).toEqual({ tipo: "voltar" })
    expect(acaoDaSeta({ parte: null, previa: true, novo: false }, undefined, true)).toEqual({
      tipo: "navegar",
      href: "/meu-negocio",
      replace: true,
      dentroDeMeuNegocio: false,
    })
  })
})

describe("F07 — resposta de envio antigo e envio por chave", () => {
  it("só apaga o rascunho quando ele ainda é o enviado e avisa quem lê", () => {
    limparRascunhos(CONTA)
    const enviado = { tipo: "horario" as const, texto: "Só sábado" }
    expect(rascunhosIguais(undefined, enviado)).toBe(false)
    expect(rascunhosIguais(enviado, { tipo: "horario", texto: "Só sábado" })).toBe(true)
    guardarRascunhoDaParte(CONTA, "horario", enviado)
    let avisos = 0
    const parar = acompanharRascunhos(CONTA, () => {
      avisos += 1
    })
    expect(apagarRascunhoSeAindaFor(CONTA, "horario", enviado)).toBe(true)
    expect(avisos).toBe(1)
    expect(temRascunho(lerRascunhos(CONTA))).toBe(false)

    guardarRascunhoDaParte(CONTA, "horario", enviado)
    guardarRascunhoDaParte(CONTA, "horario", { tipo: "horario", texto: "Domingo" })
    expect(apagarRascunhoSeAindaFor(CONTA, "horario", enviado)).toBe(false)
    expect(rascunhoDaParte(lerRascunhos(CONTA), "horario")?.texto).toBe("Domingo")
    parar()
    limparRascunhos(CONTA)
  })

  it("o envio em curso é visível por chave, inclusive para instância remontada", () => {
    const chave = "teste-8d-envio"
    const ouvinte = vi.fn()
    const parar = acompanharEnvio(chave, ouvinte)
    expect(enviandoNaChave(chave)).toBe(false)
    marcarEnvio(chave, true)
    expect(enviandoNaChave(chave)).toBe(true)
    expect(ouvinte).toHaveBeenCalledTimes(1)
    marcarEnvio(chave, false)
    expect(enviandoNaChave(chave)).toBe(false)
    expect(ouvinte).toHaveBeenCalledTimes(2)
    parar()
    marcarEnvio(chave, true)
    expect(ouvinte).toHaveBeenCalledTimes(2)
    marcarEnvio(chave, false)
  })

  it("fechar o Telefone descarta o rascunho de público", () => {
    expect(descartaTelefoneAoFechar("telefone", null)).toBe(true)
    expect(descartaTelefoneAoFechar("telefone", "ficha")).toBe(true)
    expect(descartaTelefoneAoFechar("ficha", null)).toBe(false)
    expect(descartaTelefoneAoFechar(null, "telefone")).toBe(false)
  })
})

describe("F07 — cache por escopo e detalhes", () => {
  it("mescla só o campo mudado sobre a ficha atual do cache", () => {
    const cliente = new QueryClient()
    cliente.setQueryData(chaveDaMinhaFicha(CONTA), {
      ficha: ficha({ horario: "Antigo", bairros: ["Centro"] }),
      categorias: CATEGORIAS,
      tipoDaConta: "membro",
    })
    atualizarFichaNoCache(cliente, CONTA, (atual) => ({ ...atual, horario: "Novo" }))
    const depois = lerFichaDoCache(cliente, CONTA)
    expect(depois?.horario).toBe("Novo")
    expect(depois?.bairros).toEqual(["Centro"])
    expect(depois?.nome).toBe("Marmitas da Ju")
  })

  it("conta gravada no cache só vale para o mesmo escopo", () => {
    fixarEscopoDaConta(CONTA)
    const cliente = new QueryClient()
    const conta = {
      email: "ju@exemplo.test",
      temFicha: true,
      telefone: "+5592988887777",
      telefonePublico: true,
    }
    cliente.setQueryData(chaveDaContaDoNegocio(CONTA), conta)
    guardarContaNoCache(cliente, OUTRA_CONTA, { ...conta, telefone: "+5592977776666" })
    expect(cliente.getQueryData(chaveDaContaDoNegocio(CONTA))).toEqual(conta)
    guardarContaNoCache(cliente, CONTA, { ...conta, telefone: "+5592977776666" })
    expect(cliente.getQueryData(chaveDaContaDoNegocio(CONTA))).toMatchObject({
      telefone: "+5592977776666",
    })
  })
})

describe("F07 — releitura e recuperação de criação", () => {
  it("relê a ficha uma vez no erro de imagem vencida", () => {
    let releituras = 0
    const reler = criarReleituraUnica(() => {
      releituras += 1
    })
    reler()
    reler()
    reler()
    expect(releituras).toBe(1)
  })

  it("sem rede e sem cache é sem conexão, não esqueleto eterno", () => {
    expect(
      semRedeNaConsulta({ fetchStatus: "paused", data: undefined, isError: false, error: null }),
    ).toBe(true)
    expect(
      semRedeNaConsulta({
        fetchStatus: "idle",
        data: undefined,
        isError: true,
        error: new FalhaDaApi("rede", 0),
      }),
    ).toBe(true)
    expect(
      semRedeNaConsulta({
        fetchStatus: "idle",
        data: undefined,
        isError: true,
        error: new FalhaDaApi("indisponivel", 503),
      }),
    ).toBe(false)
    expect(
      semRedeNaConsulta({
        fetchStatus: "paused",
        data: { ficha: null },
        isError: false,
        error: null,
      }),
    ).toBe(false)
  })

  it("reconhece o serviço ou a foto criado antes da resposta de rede se perder", () => {
    const antes = [{ id: "s1", titulo: "A", descricao: null, precoCentavos: 100 }]
    const depois = [...antes, { id: "s2", titulo: "B", descricao: "d", precoCentavos: 200 }]
    expect(
      servicoCriadoNaRecarga(antes, depois, {
        titulo: "B",
        descricao: "d",
        precoCentavos: 200,
      })?.id,
    ).toBe("s2")
    expect(
      servicoCriadoNaRecarga(antes, depois, {
        titulo: "B",
        descricao: "outra",
        precoCentavos: 200,
      }),
    ).toBeUndefined()
    expect(
      servicoCriadoNaRecarga(antes, antes, {
        titulo: "A",
        descricao: "",
        precoCentavos: 100,
      }),
    ).toBeUndefined()

    const fotosAntes = [{ id: "f1", url: "u1", legenda: "antes" }]
    const fotosDepois = [...fotosAntes, { id: "f2", url: "u2", legenda: "Depois" }]
    expect(fotoCriadaNaRecarga(fotosAntes, fotosDepois, " Depois ")?.id).toBe("f2")
    expect(fotoCriadaNaRecarga(fotosAntes, fotosDepois, "outra")).toBeUndefined()
    expect(fotoCriadaNaRecarga(fotosAntes, fotosAntes, "antes")).toBeUndefined()
  })
})
