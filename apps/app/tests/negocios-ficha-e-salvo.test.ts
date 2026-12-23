import { describe, expect, it } from "vitest"
import { criarAcaoOtimista } from "@/lib/acao-otimista"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { ListaDeNegocios, Negocio, ResumoDoNegocio } from "@/lib/dados/negocios"
import {
  contatoSelecionado,
  contatosDaFicha,
  linkDoWhatsApp,
  mensagemInicial,
} from "@/src/negocios/contato"
import { estadoDaFalha, mensagemDaFalha } from "@/src/negocios/falha"
import { precoDoServico } from "@/src/negocios/ficha"
import { ehIdDeNegocio } from "@/src/negocios/id"
import {
  alternarSalvoOtimista,
  atualizarFicha,
  atualizarPaginas,
  avisoDoSalvo,
  type DadosDaLista,
} from "@/src/negocios/salvo"

function resumo(partes: Partial<ResumoDoNegocio> & { id: string; nome: string }): ResumoDoNegocio {
  return {
    categoria: "assistencia_tecnica",
    categoriaNome: "Assistência técnica",
    descricao: null,
    reivindicado: false,
    indicacoes: 0,
    ...partes,
  }
}

function pagina(negocios: readonly ResumoDoNegocio[]): ListaDeNegocios {
  return {
    negocios,
    categorias: [{ id: "assistencia_tecnica", nome: "Assistência técnica" }],
    cidade: "Cidade Nova",
    proximo: null,
  }
}

describe("falhas da ficha e da lista", () => {
  it("403 vira sem permissão com o motivo da cidade", () => {
    const falha = new FalhaDaApi("recusado", 403, "sem-cidade")
    expect(estadoDaFalha(falha)).toBe("sem-permissao")
    expect(mensagemDaFalha(falha, "lista")).toBe("Escolha a sua cidade para ver os negócios de lá.")
  })

  it("404 vira negócio indisponível", () => {
    const falha = new FalhaDaApi("nao-encontrado", 404, "negocio-nao-encontrado")
    expect(estadoDaFalha(falha)).toBe("indisponivel")
    expect(mensagemDaFalha(falha, "ficha")).toBe("Este negócio não está mais disponível.")
  })

  it("sem conexão vira sem-conexao e pede para tentar de novo", () => {
    const falha = new FalhaDaApi("rede", 0)
    expect(estadoDaFalha(falha)).toBe("sem-conexao")
    expect(mensagemDaFalha(falha, "salvar")).toBe(
      "Sem conexão. Confira a internet e tente de novo.",
    )
  })

  it("erro desconhecido usa a frase da ação; mensagem do servidor vem primeiro", () => {
    expect(estadoDaFalha(new Error("boom"))).toBe("erro")
    expect(mensagemDaFalha(new Error("boom"), "relato")).toBe(
      "Não foi possível enviar a correção. Tente de novo.",
    )
    const conflito = new FalhaDaApi("conflito", 409, "ja-relatado", "Já recebemos um relato.")
    expect(mensagemDaFalha(conflito, "relato")).toBe("Já recebemos um relato.")
    expect(mensagemDaFalha(new FalhaDaApi("limite", 429), "relato")).toBe(
      "Muitas tentativas seguidas. Espere um pouco.",
    )
  })

  it("sessão vencida não é permissão para seguir", () => {
    expect(estadoDaFalha(new FalhaDaApi("sem-sessao", 401))).toBe("sem-permissao")
    expect(mensagemDaFalha(new FalhaDaApi("sem-sessao", 401), "ficha")).toBe(
      "Sua sessão expirou. Entre de novo para continuar.",
    )
  })
})

describe("id malformado", () => {
  it("aceita o UUID que o servidor aceita", () => {
    expect(ehIdDeNegocio("7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60")).toBe(true)
  })

  it("recusa id torto sem chamar o servidor (negativo)", () => {
    expect(ehIdDeNegocio("")).toBe(false)
    expect(ehIdDeNegocio("chaveiro")).toBe(false)
    expect(ehIdDeNegocio("7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f6")).toBe(false)
    expect(ehIdDeNegocio("7f1c2a9e-3b4d-4c5e-cf6a-1b2c3d4e5f60")).toBe(false)
    expect(ehIdDeNegocio("../7f1c2a9e-3b4d-4c5e-8f6a-1b2c3d4e5f60")).toBe(false)
  })
})

describe("telefone e WhatsApp da ficha", () => {
  it("sem telefone não há contato inventado", () => {
    expect(contatosDaFicha({ telefone: null, telefoneSecundario: null })).toEqual([])
    expect(contatosDaFicha({ telefone: "+123", telefoneSecundario: "92988887777" })).toEqual([])
  })

  it("celular chama no WhatsApp; fixo liga; principal e secundário entram", () => {
    const contatos = contatosDaFicha({
      telefone: "+5592988887777",
      telefoneSecundario: "+559232321234",
    })
    expect(contatos).toEqual([
      {
        telefone: "+5592988887777",
        visivel: "(92) 98888-7777",
        tipo: "whatsapp",
        href: "https://wa.me/5592988887777",
        rotulo: "Chamar no WhatsApp",
      },
      {
        telefone: "+559232321234",
        visivel: "(92) 3232-1234",
        tipo: "ligar",
        href: "tel:+559232321234",
        rotulo: "Ligar para o negócio",
      },
    ])
  })

  it("a mensagem revisada vai codificada no link do WhatsApp", () => {
    const mensagem = "Olá! Quero orçamento de ar-condicionado? Instalar & limpar.\nObrigado!"
    const link = linkDoWhatsApp("+5592988887777", mensagem)
    expect(link).toBe(`https://wa.me/5592988887777?text=${encodeURIComponent(mensagem)}`)
    expect(link).toContain("Ol%C3%A1")
    expect(link).toContain("%26")
    expect(link).toContain("%0A")
    expect(link).not.toContain(" ")
    expect(new URL(link ?? "").searchParams.get("text")).toBe(mensagem)
  })

  it("mensagem vazia abre só a conversa; fixo ou número ausente não tem link (negativo)", () => {
    expect(linkDoWhatsApp("+5592988887777", "   ")).toBe("https://wa.me/5592988887777")
    expect(linkDoWhatsApp("+559232321234", "Oi")).toBeNull()
    expect(linkDoWhatsApp(null, "Oi")).toBeNull()
    expect(mensagemInicial("Chaveiro Central")).toContain("Chaveiro Central")
  })
})

describe("serviços da ficha", () => {
  it("preço nulo é sob consulta, zero é grátis e centavos são exatos", () => {
    expect(precoDoServico(null)).toBe("Sob consulta")
    expect(precoDoServico(0)).toBe("Grátis")
    const limpo = (centavos: number) => precoDoServico(centavos).replace(/\u00a0/g, " ")
    expect(limpo(15_000)).toBe("R$ 150,00")
    expect(limpo(1_990)).toBe("R$ 19,90")
    expect(limpo(49)).toBe("R$ 0,49")
  })
})

describe("seleção de contato da ficha", () => {
  it("resolve o WhatsApp pela resposta atual e fecha quando o contato escolhido saiu (negativo)", () => {
    const antes = { telefone: "+5592988887777", telefoneSecundario: "+559232321234" }
    expect(contatoSelecionado(antes, "principal")?.telefone).toBe("+5592988887777")
    expect(contatoSelecionado(antes, "secundario")).toBeNull()
    // A releitura tirou o principal: a seleção do principal não escorrega para o secundário.
    const semPrincipal = { telefone: null, telefoneSecundario: "+5592988887779" }
    expect(contatoSelecionado(semPrincipal, "principal")).toBeNull()
    // A releitura tirou todos os telefones: nenhuma seleção sobrou.
    expect(contatoSelecionado({ telefone: null, telefoneSecundario: null }, "principal")).toBeNull()
    expect(contatoSelecionado(antes, null)).toBeNull()
  })
})

describe("salvar com volta atrás", () => {
  function dados(inicial: boolean): DadosDaLista {
    return {
      pages: [pagina([resumo({ id: "n1", nome: "Climatiza", salvo: inicial })])],
    }
  }

  function ficha(inicial: boolean): Negocio {
    return {
      ...resumo({ id: "n1", nome: "Climatiza", salvo: inicial }),
      cidade: "Cidade Nova",
      salvo: inicial,
      instagram: null,
      linkExterno: null,
      telefone: null,
      telefoneSecundario: null,
      podePedir: true,
      servicos: [],
      horario: null,
      bairros: [],
      foto: null,
      fotoDescricao: null,
    }
  }

  it("aplica na hora, grava uma vez e devolve sucesso com o aviso", async () => {
    const acao = criarAcaoOtimista()
    let estado = dados(false)
    let gravado: boolean | null = null
    const resultado = await alternarSalvoOtimista({
      acao,
      id: "n1",
      salvoAtual: false,
      aplicar: (alvo) => {
        estado = atualizarPaginas(estado, "n1", alvo)
      },
      reverter: () => {
        estado = atualizarPaginas(estado, "n1", false)
      },
      gravar: async (alvo) => {
        gravado = alvo
      },
      mensagemDaRecusa: () => "",
    })
    expect(resultado).toEqual({ tipo: "sucesso" })
    expect(gravado).toBe(true)
    expect(estado.pages[0]?.negocios[0]?.salvo).toBe(true)
    expect(avisoDoSalvo(true)).toBe("Salvo")
    expect(avisoDoSalvo(false)).toBe("Removido dos salvos")
  })

  it("salvar que falha volta atrás e devolve o motivo", async () => {
    const acao = criarAcaoOtimista()
    let estado = dados(false)
    const resultado = await alternarSalvoOtimista({
      acao,
      id: "n1",
      salvoAtual: false,
      aplicar: (alvo) => {
        estado = atualizarPaginas(estado, "n1", alvo)
      },
      reverter: () => {
        estado = atualizarPaginas(estado, "n1", false)
      },
      gravar: async () => {
        throw new FalhaDaApi("rede", 0)
      },
      mensagemDaRecusa: (falha) => mensagemDaFalha(falha, "salvar"),
    })
    expect(resultado).toEqual({
      tipo: "recusa",
      mensagem: "Sem conexão. Confira a internet e tente de novo.",
    })
    expect(estado.pages[0]?.negocios[0]?.salvo).toBe(false)
  })

  it("a ficha e as páginas guardam o mesmo favorito, sem tocar noutro item", () => {
    const antes = dados(false)
    const atualizado = atualizarPaginas(
      {
        pages: [
          pagina([
            resumo({ id: "n1", nome: "Climatiza", salvo: false }),
            resumo({ id: "n2", nome: "Pintura", salvo: false }),
          ]),
        ],
      },
      "n1",
      true,
    )
    expect(atualizado.pages[0]?.negocios.map((n) => n.salvo)).toEqual([true, false])
    expect(antes.pages[0]?.negocios[0]?.salvo).toBe(false)

    const original = ficha(false)
    expect(atualizarFicha(original, "n1", true).salvo).toBe(true)
    expect(atualizarFicha(original, "outro", true).salvo).toBe(false)
    expect(original.salvo).toBe(false)
  })
})
