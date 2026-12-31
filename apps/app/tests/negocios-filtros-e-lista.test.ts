import { describe, expect, it } from "vitest"
import type { ListaDeNegocios, ResumoDoNegocio } from "@/lib/dados/negocios"
import { statusDoNegocio } from "@/src/negocios/atendimento"
import { juntarNegocios } from "@/src/negocios/consulta"
import {
  buscaComFiltros,
  buscaDoRoteador,
  comCategoria,
  escolhidos,
  FILTROS_DE_NEGOCIOS_VAZIOS,
  filtrarNegocios,
  lerFiltrosDeNegocios,
  semVilaDeFora,
  temFiltroAtivo,
  urlComFiltros,
} from "@/src/negocios/filtros"
import { ordenarNegocios, ordensDisponiveis } from "@/src/negocios/opcoes"
import {
  alternarAtendimento,
  opcoesDeAtendimento,
  opcoesDeBairro,
  opcoesDeQuando,
  opcoesDeTipo,
  oQueTirar,
  quandoDaBarra,
} from "@/src/negocios/recorte"

function resumo(partes: Partial<ResumoDoNegocio> & { id: string; nome: string }): ResumoDoNegocio {
  return {
    categoria: "casa_e_reformas",
    categoriaNome: "Casa e reformas",
    descricao: null,
    reivindicado: false,
    indicacoes: 0,
    ...partes,
  }
}

function pagina(partes: Partial<ListaDeNegocios> = {}): ListaDeNegocios {
  return {
    negocios: [],
    categorias: [
      { id: "casa_e_reformas", nome: "Casa e reformas" },
      { id: "assistencia_tecnica", nome: "Assistência técnica" },
    ],
    cidade: "Cidade Nova",
    proximo: null,
    comFotos: 0,
    ...partes,
  }
}

describe("filtros de Negócios na URL", () => {
  it("vila=1 vai e volta no endereço, e sai quando a lista não traz marca", () => {
    const filtros = lerFiltrosDeNegocios("?vila=1&q=bolo")
    expect(filtros).toEqual({ ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "bolo", vila: true })
    expect(lerFiltrosDeNegocios(buscaComFiltros(filtros))).toEqual(filtros)
    expect(lerFiltrosDeNegocios(buscaDoRoteador(filtros))).toEqual(filtros)
    expect(temFiltroAtivo({ ...FILTROS_DE_NEGOCIOS_VAZIOS, vila: true })).toBe(true)
    const marcado = resumo({ id: "a", nome: "A", vila: "entrega" })
    const comum = resumo({ id: "b", nome: "B" })
    const soVila = { ...FILTROS_DE_NEGOCIOS_VAZIOS, vila: true }
    expect(filtrarNegocios([marcado, comum], soVila)).toEqual([marcado])
    expect(semVilaDeFora(soVila, [marcado, comum])).toBe(soVila)
    expect(semVilaDeFora(soVila, [comum])).toEqual(FILTROS_DE_NEGOCIOS_VAZIOS)
  })

  it("sem parâmetro é a lista sem filtro", () => {
    expect(lerFiltrosDeNegocios({})).toEqual(FILTROS_DE_NEGOCIOS_VAZIOS)
    expect(lerFiltrosDeNegocios("")).toEqual(FILTROS_DE_NEGOCIOS_VAZIOS)
  })

  it("lê busca, categoria, grupo do Explorar e salvos", () => {
    expect(
      lerFiltrosDeNegocios({
        q: "  chaveiro ",
        categoria: "casa_e_reformas",
        grupo: "reparos",
        salvo: "1",
      }),
    ).toEqual({
      ...FILTROS_DE_NEGOCIOS_VAZIOS,
      q: "chaveiro",
      categoria: "casa_e_reformas",
      grupo: "reparos",
      salvo: true,
    })
    expect(lerFiltrosDeNegocios("?q=limpeza&categoria=pets&salvo=1")).toEqual({
      ...FILTROS_DE_NEGOCIOS_VAZIOS,
      q: "limpeza",
      categoria: "pets",
      grupo: null,
      salvo: true,
    })
  })

  it("categoria desconhecida e valor torto não inventam filtro (negativo)", () => {
    expect(lerFiltrosDeNegocios({ categoria: "banco" }).categoria).toBeNull()
    expect(lerFiltrosDeNegocios({ categoria: "" }).categoria).toBeNull()
    expect(lerFiltrosDeNegocios({ categoria: ["pets", "beleza"] }).categoria).toBeNull()
    expect(lerFiltrosDeNegocios({ grupo: "inexistente" }).grupo).toBeNull()
    expect(lerFiltrosDeNegocios({ grupo: "" }).grupo).toBeNull()
    expect(lerFiltrosDeNegocios({ q: 42 }).q).toBe("")
    expect(lerFiltrosDeNegocios({ salvo: "0" }).salvo).toBe(false)
    expect(lerFiltrosDeNegocios({ salvo: "sim" }).salvo).toBe(false)
    expect(lerFiltrosDeNegocios("?grupo=42").grupo).toBeNull()
  })

  it("filtro no padrão some do endereço; filtro ativo volta e é lido de novo", () => {
    expect(urlComFiltros("/negocios", FILTROS_DE_NEGOCIOS_VAZIOS)).toBe("/negocios")
    const url = urlComFiltros("/negocios", {
      ...FILTROS_DE_NEGOCIOS_VAZIOS,
      q: "chaveiro",
      categoria: "casa_e_reformas",
      grupo: null,
      salvo: true,
    })
    expect(url).toBe("/negocios?q=chaveiro&categoria=casa_e_reformas&salvo=1")
    const busca = url.slice("/negocios".length)
    expect(lerFiltrosDeNegocios(busca)).toEqual({
      ...FILTROS_DE_NEGOCIOS_VAZIOS,
      q: "chaveiro",
      categoria: "casa_e_reformas",
      grupo: null,
      salvo: true,
    })
  })

  it("o link do Explorar com ?grupo= vira o grupo e sai no endereço", () => {
    expect(urlComFiltros("/negocios", { ...FILTROS_DE_NEGOCIOS_VAZIOS, grupo: "reparos" })).toBe(
      "/negocios?grupo=reparos",
    )
    expect(buscaComFiltros({ ...FILTROS_DE_NEGOCIOS_VAZIOS, grupo: "reparos" })).toBe(
      "?grupo=reparos",
    )
  })
})

describe("recorte da lista", () => {
  it("grupo com dois códigos filtra no cliente pelos dois códigos", () => {
    const lista = [
      resumo({ id: "n1", nome: "Ar-Condicionado", categoria: "assistencia_tecnica" }),
      resumo({ id: "n2", nome: "Pintura", categoria: "casa_e_reformas" }),
      resumo({ id: "n3", nome: "Passeio", categoria: "pets" }),
    ]
    const filtrados = filtrarNegocios(lista, {
      ...FILTROS_DE_NEGOCIOS_VAZIOS,
      q: "",
      categoria: null,
      grupo: "reparos",
      salvo: false,
    })
    expect(filtrados.map((n) => n.id)).toEqual(["n1", "n2"])
  })

  it("filtra por salvos e por busca, mantendo a ordem recebida", () => {
    const lista = [
      resumo({ id: "n1", nome: "Alfa", salvo: true }),
      resumo({ id: "n2", nome: "Beta", salvo: false }),
      resumo({ id: "n3", nome: "Alfa Gás", salvo: true }),
    ]
    const salvos = filtrarNegocios(lista, {
      ...FILTROS_DE_NEGOCIOS_VAZIOS,
      q: "",
      categoria: null,
      grupo: null,
      salvo: true,
    })
    expect(salvos.map((n) => n.id)).toEqual(["n1", "n3"])
    const busca = filtrarNegocios(lista, {
      ...FILTROS_DE_NEGOCIOS_VAZIOS,
      q: "alfa",
      categoria: null,
      grupo: null,
      salvo: false,
    })
    expect(busca.map((n) => n.id)).toEqual(["n1", "n3"])
    const buscaVazia = filtrarNegocios(lista, {
      ...FILTROS_DE_NEGOCIOS_VAZIOS,
      q: "palavra que não existe",
      categoria: null,
      grupo: null,
      salvo: false,
    })
    expect(buscaVazia).toEqual([])
  })

  it("tem filtro ativo só quando algum recorte está ligado", () => {
    expect(temFiltroAtivo(FILTROS_DE_NEGOCIOS_VAZIOS)).toBe(false)
    expect(temFiltroAtivo({ ...FILTROS_DE_NEGOCIOS_VAZIOS, q: "   " })).toBe(false)
    expect(temFiltroAtivo({ ...FILTROS_DE_NEGOCIOS_VAZIOS, salvo: true })).toBe(true)
    expect(temFiltroAtivo({ ...FILTROS_DE_NEGOCIOS_VAZIOS, grupo: "reparos" })).toBe(true)
  })
})

describe("tipo, atendimento, bairro e ordem", () => {
  const F = FILTROS_DE_NEGOCIOS_VAZIOS
  const lista = [
    resumo({
      id: "n1",
      nome: "Alfa",
      descricao: "Segmento: Costura. Ajusta farda",
      bairros: ["Centro", "Flores"],
      modos: ["em_casa"],
      indicacoes: 1,
      completo: 20,
    }),
    resumo({
      id: "n2",
      nome: "Beta",
      descricao: "Segmento: Pintura.",
      bairros: ["Flores"],
      aceitaCartao: true,
      foto: "f.jpg",
      indicacoes: 3,
      completo: 12,
    }),
    resumo({ id: "n3", nome: "Gama", categoria: "pets", categoriaNome: "Pets" }),
  ]
  const ids = (filtros: Partial<typeof F>) =>
    filtrarNegocios(lista, { ...F, ...filtros }).map((n) => n.id)

  it("vão para a URL e voltam; valor torto não vira filtro", () => {
    const filtros = {
      ...F,
      tipos: ["Costura", "Pintura"],
      atendimento: ["foto"],
      bairros: ["Centro"],
      ordem: "nome" as const,
    }
    expect(lerFiltrosDeNegocios(buscaComFiltros(filtros))).toEqual(filtros)
    expect(lerFiltrosDeNegocios(buscaDoRoteador(filtros))).toEqual(filtros)
    expect(escolhidos(filtros)).toBe(4)
    expect(temFiltroAtivo(filtros)).toBe(true)
    expect(
      lerFiltrosDeNegocios({ atende: "foto|inventado|foto", bairro: 3, ordem: "paga" }),
    ).toEqual({ ...F, atendimento: ["foto"] })
  })

  it("bairro e tipo somam opções; atendimento exige todas", () => {
    expect(ids({ bairros: ["Centro", "Flores"] })).toEqual(["n1", "n2"])
    expect(ids({ tipos: ["Pintura"] })).toEqual(["n2"])
    expect(ids({ atendimento: ["foto", "cartao"] })).toEqual(["n2"])
    expect(ids({ atendimento: ["foto", "em_casa"] })).toEqual([])
  })

  it("trocar de categoria tira tipo e atendimento da anterior e mantém bairro e fotos", () => {
    const antes = {
      ...F,
      categoria: "pets",
      tipos: ["x"],
      atendimento: ["foto", "entrega"],
      bairros: ["Centro"],
    }
    expect(comCategoria(antes, "beleza")).toEqual({
      ...F,
      categoria: "beleza",
      atendimento: ["foto"],
      bairros: ["Centro"],
    })
  })

  it("ordena por completos, nome ou indicados, e quem empata fica de A a Z", () => {
    const nomes = (ordem: typeof F.ordem) => ordenarNegocios(lista, ordem).map((n) => n.id)
    expect(nomes("completos")).toEqual(["n1", "n2", "n3"])
    expect(nomes("indicados")).toEqual(["n2", "n1", "n3"])
    expect(nomes("nome")).toEqual(["n1", "n2", "n3"])
    expect(ordensDisponiveis([resumo({ id: "x", nome: "X" })]).map((o) => o.id)).toEqual([
      "completos",
      "nome",
    ])
  })

  it("mais perto: menor distância primeiro, sem distância no fim, e só existe quando há", () => {
    const comDistancia = [
      resumo({ id: "a", nome: "A" }),
      resumo({ id: "b", nome: "B", distanciaKm: 4 }),
      resumo({ id: "c", nome: "C", distanciaKm: 0 }),
    ]
    expect(ordenarNegocios(comDistancia, "perto").map((n) => n.id)).toEqual(["c", "b", "a"])
    expect(ordensDisponiveis(comDistancia).map((o) => o.id)).toContain("perto")
    expect(ordensDisponiveis(lista).map((o) => o.id)).not.toContain("perto")
  })

  it("quando: uma escolha só, conta quem atende e some quando não separa nada", () => {
    const quando = (id: string, ...codigos: string[]) =>
      resumo({
        id,
        nome: id,
        agora: { quando: codigos, tom: "ok", detalhe: "até 18h", amanha: null },
      })
    const cidade = [
      quando("a", "aberto", "hoje", "amanha"),
      quando("b", "hoje", "amanha"),
      resumo({ id: "c", nome: "C" }),
    ]
    const opcoes = opcoesDeQuando(cidade, F)
    expect(opcoes.map((o) => [o.valor, o.conta])).toEqual([
      ["aberto", 1],
      ["hoje", 2],
      ["amanha", 2],
    ])
    expect(quandoDaBarra(opcoes)?.rotulo).toBe("Aberto agora")
    expect(opcoesDeQuando(cidade, { ...F, categoria: "casa_e_reformas" })[0]?.rotulo).toBe(
      "Atende agora",
    )
    // "Ainda hoje" igual a "Aberto agora" some; ninguém ou todos também.
    expect(
      opcoesDeQuando([quando("a", "aberto", "hoje"), resumo({ id: "c", nome: "C" })], F).map(
        (o) => o.valor,
      ),
    ).toEqual(["aberto"])
    expect(opcoesDeQuando([quando("a", "aberto")], F)).toEqual([])
    // poucos informaram o horário: o filtro não aparece, salvo a escolha já feita.
    const semHorario = ["d", "e", "f", "g"].map((id) => resumo({ id, nome: id }))
    const poucos = [quando("a", "aberto"), ...semHorario]
    expect(opcoesDeQuando(poucos, F)).toEqual([])
    expect(opcoesDeQuando(poucos, { ...F, atendimento: ["aberto"] }).map((o) => o.valor)).toEqual([
      "aberto",
    ])
    expect(alternarAtendimento(["foto", "aberto"], "amanha")).toEqual(["foto", "amanha"])
    expect(alternarAtendimento(["foto", "aberto"], "aberto")).toEqual(["foto"])
    expect(filtrarNegocios(cidade, { ...F, atendimento: ["aberto"] }).map((n) => n.id)).toEqual([
      "a",
    ])
  })

  it("distância: só passos conhecidos no endereço; sem distância, o negócio sai", () => {
    expect(lerFiltrosDeNegocios({ km: 5 }).km).toBe(5)
    expect(lerFiltrosDeNegocios(buscaComFiltros({ ...F, km: 2 })).km).toBe(2)
    expect(lerFiltrosDeNegocios({ km: "7" }).km).toBeNull()
    const cidade = [
      resumo({ id: "a", nome: "A", distanciaKm: 1.4 }),
      resumo({ id: "b", nome: "B", distanciaKm: 6 }),
      resumo({ id: "c", nome: "C" }),
    ]
    expect(filtrarNegocios(cidade, { ...F, km: 2 }).map((n) => n.id)).toEqual(["a"])
    expect(oQueTirar(cidade.slice(1), { ...F, km: 1 })).toMatchObject([
      { rotulo: "Até 1 km", conta: 2 },
    ])
  })

  it("a linha diz o horário; o aviso do dono vale mais", () => {
    const agora = {
      quando: ["amanha"],
      tom: "ok",
      detalhe: "até 18h",
      amanha: "8h às 12h",
    } as const
    const base = { categoria: "alimentacao", agora }
    expect(statusDoNegocio(base)).toEqual({ tom: "ok", forte: "Aberto", resto: " até 18h" })
    expect(statusDoNegocio({ ...base, categoria: "beleza" })?.forte).toBe("Atende")
    expect(statusDoNegocio(base, true)?.forte).toBe("Amanhã, 8h às 12h")
    const hoje = { ...base, pausa: { hoje: true, voltaEm: null } }
    expect(statusDoNegocio(hoje)?.forte).toBe("Fechado hoje")
    expect(statusDoNegocio(hoje, true)?.forte).toBe("Amanhã, 8h às 12h")
    const ferias = { ...base, pausa: { hoje: false, voltaEm: "2027-01-10" } }
    expect(statusDoNegocio(ferias, true)?.forte).toBe("De férias")
    expect(statusDoNegocio({ categoria: "alimentacao" })).toBeNull()
  })

  it("as opções contam o que sobra e somem quando não separam nada", () => {
    const casa = { ...F, categoria: "casa_e_reformas" }
    expect(opcoesDeTipo(lista, casa).map((o) => [o.valor, o.conta])).toEqual([
      ["Costura", 1],
      ["Pintura", 1],
    ])
    expect(opcoesDeTipo(lista, F)).toEqual([])
    expect(opcoesDeBairro(lista, F).map((o) => [o.valor, o.conta])).toEqual([
      ["Centro", 1],
      ["Flores", 2],
    ])
    expect(opcoesDeAtendimento(lista, F).map((o) => o.valor)).toEqual(["foto", "em_casa", "cartao"])
    expect(opcoesDeAtendimento([lista[1] as ResumoDoNegocio], F)).toEqual([])
  })

  it("quando nada sobra, diz o que tirar, do que mais devolve ao que menos", () => {
    const saidas = oQueTirar(lista, { ...F, bairros: ["Flores"], atendimento: ["foto", "em_casa"] })
    expect(saidas.map((s) => [s.rotulo, s.conta])).toEqual([
      ["Com fotos", 1],
      ["Atende em casa", 1],
    ])
  })
})

describe("paginação da lista", () => {
  it("junta páginas sem repetir id e ordena por nome", () => {
    const juntada = juntarNegocios([
      pagina({
        negocios: [resumo({ id: "b", nome: "Zebra" }), resumo({ id: "a", nome: "Alfa" })],
        proximo: "cursor-2",
      }),
      pagina({
        negocios: [resumo({ id: "a", nome: "Alfa" }), resumo({ id: "c", nome: "Médio" })],
        proximo: "cursor-3",
      }),
      pagina({ negocios: [resumo({ id: "d", nome: "Brisa" })], proximo: null }),
    ])
    expect(juntada?.negocios.map((n) => n.nome)).toEqual(["Alfa", "Brisa", "Médio", "Zebra"])
    expect(juntada?.negocios.map((n) => n.id)).toEqual(["a", "d", "c", "b"])
    expect(juntada?.proximo).toBeNull()
  })

  it("a página seguinte mantém o próximo cursor da última página compatível", () => {
    const juntada = juntarNegocios([
      pagina({ negocios: [resumo({ id: "a", nome: "Alfa" })], proximo: "cursor-2" }),
    ])
    expect(juntada?.proximo).toBe("cursor-2")
  })

  it("página de outra cidade não é somada: só vale a primeira (negativo)", () => {
    const juntada = juntarNegocios([
      pagina({ negocios: [resumo({ id: "a", nome: "Alfa" })], proximo: "cursor-2" }),
      pagina({
        cidade: "Outra Cidade",
        negocios: [resumo({ id: "x", nome: "Forasteiro" })],
        proximo: "cursor-3",
      }),
    ])
    expect(juntada?.negocios.map((n) => n.id)).toEqual(["a"])
    expect(juntada?.proximo).toBe("cursor-2")
  })

  it("sem páginas não há lista", () => {
    expect(juntarNegocios([])).toBeNull()
  })
})
