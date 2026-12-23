import { describe, expect, it } from "vitest"
import { progressoInicial } from "../src/entrada/estrutura/fluxo"
import { ABAS_PRINCIPAIS, abaDoCaminho } from "../src/navegacao/abas"
import {
  guardarRolagem,
  lerRolagem,
  limparRolagens,
  rolagemQueCabe,
} from "../src/navegacao/rolagem"
import { tituloDaPagina } from "../src/navegacao/titulo"
import { aoVoltarNoAparelho } from "../src/navegacao/voltar"
import {
  alvoDaTelaDeEntrada,
  caminhoDoPassoDaEntrada,
  destinoDoRetorno,
  navegacaoDoRetorno,
  passoConhecido,
  retornoDeOutraAplicacao,
} from "../src/sessao/entrada-destinos"
import { caminhoDeEntrada, decidirAcesso, rotaDaGuarda } from "../src/sessao/guarda"
import type { Sessao } from "../src/sessao/sessao"

const visitante: Sessao = { estado: "visitante" }
const conta: Sessao = { estado: "conta", escopo: "conta-a", nivel: 2 }
const contaZero: Sessao = { estado: "conta", escopo: "conta-a", nivel: 0 }
const entrada: Sessao = {
  estado: "entrada",
  escopo: "conta-a",
  passo: "cidade",
  nivel: 0,
  progresso: { ...progressoInicial(), etapa: "cidade", autenticado: true },
}

describe("ordem das abas", () => {
  it("são quatro, na ordem Explorar, Comunidade, Negócios, Você", () => {
    expect(ABAS_PRINCIPAIS.map((aba) => aba.rotulo)).toEqual([
      "Explorar",
      "Comunidade",
      "Negócios",
      "Você",
    ])
    expect(ABAS_PRINCIPAIS.map((aba) => aba.aba)).toEqual([
      "inicio",
      "comunidade",
      "mercado",
      "voce",
    ])
    expect(ABAS_PRINCIPAIS.map((aba) => aba.caminho)).toEqual([
      "/",
      "/comunidade",
      "/negocios",
      "/voce",
    ])
  })

  it("cada caminho acende a aba certa, inclusive o apelido /inicio", () => {
    expect(abaDoCaminho("/")).toBe("inicio")
    expect(abaDoCaminho("/inicio")).toBe("inicio")
    expect(abaDoCaminho("/comunidade")).toBe("comunidade")
    expect(abaDoCaminho("/negocios")).toBe("mercado")
    expect(abaDoCaminho("/voce")).toBe("voce")
  })

  it("Conversas e conversa não acendem aba (positivo e negativo)", () => {
    expect(abaDoCaminho("/conversas")).toBeNull()
    expect(abaDoCaminho("/conversa/abc")).toBeNull()
    expect(abaDoCaminho("/comunidade")).toBe("comunidade")
  })
})

describe("guarda de rota", () => {
  it("visitante vê o convite em todas as abas", () => {
    for (const aba of ["inicio", "comunidade", "negocios", "voce"] as const) {
      expect(decidirAcesso(aba, visitante), aba).toEqual({ tipo: "convite" })
    }
  })

  it("conta entra em todas as abas e é devolvida ao retorno quando abre a entrada", () => {
    for (const aba of ["inicio", "comunidade", "negocios", "voce"] as const) {
      expect(decidirAcesso(aba, conta), aba).toEqual({ tipo: "mostrar" })
      expect(decidirAcesso(aba, contaZero), aba).toEqual({ tipo: "mostrar" })
    }
    expect(decidirAcesso("entrar", conta)).toEqual({ tipo: "ir-para-retorno" })
  })

  it("quem está no meio da entrada volta ao passo certo em qualquer aba", () => {
    for (const aba of ["inicio", "comunidade", "negocios", "voce"] as const) {
      expect(decidirAcesso(aba, entrada), aba).toEqual({
        tipo: "ir-para-entrada",
        estado: "cidade",
      })
    }
    expect(decidirAcesso("entrar", entrada)).toEqual({ tipo: "mostrar" })
    expect(decidirAcesso("entrar", visitante)).toEqual({ tipo: "mostrar" })
  })

  it("a exceção de ?opcao=ajuda vale só em /voce, não em /mudanca", () => {
    expect(decidirAcesso(rotaDaGuarda("/voce"), visitante, "?opcao=ajuda")).toEqual({
      tipo: "mostrar",
    })
    expect(decidirAcesso(rotaDaGuarda("/mudanca"), visitante, "?opcao=ajuda")).toEqual({
      tipo: "convite",
    })
    expect(decidirAcesso(rotaDaGuarda("/mudanca"), entrada, "?opcao=ajuda")).toEqual({
      tipo: "ir-para-entrada",
      estado: "cidade",
    })
  })

  it("o caminho do roteador vira a aba da guarda", () => {
    expect(rotaDaGuarda("/")).toBe("inicio")
    expect(rotaDaGuarda("/inicio")).toBe("inicio")
    expect(rotaDaGuarda("/negocios")).toBe("negocios")
    expect(rotaDaGuarda("/voce")).toBe("voce")
    expect(rotaDaGuarda("/mudanca")).toBe("mudanca")
    expect(rotaDaGuarda("/entrar")).toBe("entrar")
    expect(rotaDaGuarda("/entrar/cidade")).toBe("entrar")
  })

  it("só aceita passo de entrada conhecido", () => {
    expect(passoConhecido("cidade")).toBe("cidade")
    expect(passoConhecido("inicio")).toBe("inicio")
    expect(passoConhecido("nao-existe")).toBeNull()
    expect(passoConhecido(null)).toBeNull()
    expect(passoConhecido(undefined)).toBeNull()
  })
})

describe("retorno da entrada", () => {
  it("monta a entrada levando o endereço interno de volta", () => {
    expect(caminhoDeEntrada("/voce", "")).toBe("/entrar?redirect=%2Fapp%2Fvoce")
    expect(caminhoDeEntrada("/", "")).toBe("/entrar?redirect=%2Fapp%2F")
    expect(caminhoDeEntrada("/comunidade", "?aba=1")).toBe(
      "/entrar?redirect=%2Fapp%2Fcomunidade%3Faba%3D1",
    )
    expect(caminhoDeEntrada("/voce", "", "cidade")).toBe("/entrar/cidade?redirect=%2Fapp%2Fvoce")
  })

  it("trocar de passo preserva o retorno validado e descarta o inválido", () => {
    expect(caminhoDoPassoDaEntrada("cidade", "/app/voce?aba=1")).toBe(
      "/entrar/cidade?redirect=%2Fapp%2Fvoce%3Faba%3D1",
    )
    expect(caminhoDoPassoDaEntrada("cidade", "/admissions?tab=pendentes")).toBe(
      "/entrar/cidade?redirect=%2Fadmissions%3Ftab%3Dpendentes",
    )
    expect(caminhoDoPassoDaEntrada(null, "/app/voce")).toBe("/entrar?redirect=%2Fapp%2Fvoce")
    for (const externo of [
      "https://exemplo.invalid/app/voce",
      "//exemplo.invalid",
      null,
      undefined,
    ]) {
      expect(caminhoDoPassoDaEntrada("cidade", externo), String(externo)).toBe("/entrar/cidade")
    }
    expect(caminhoDoPassoDaEntrada(null, "https://exemplo.invalid")).toBe("/entrar")
  })

  it("a tela de entrada escolhe o passo certo sem perder o retorno", () => {
    const naEntrada: Sessao = {
      estado: "entrada",
      escopo: "conta-a",
      passo: "cidade",
      nivel: 0,
      progresso: { ...progressoInicial(), etapa: "cidade", autenticado: true },
    }
    expect(alvoDaTelaDeEntrada("/entrar/conta", "/app/voce?aba=1", naEntrada)).toBe(
      "/entrar/cidade?redirect=%2Fapp%2Fvoce%3Faba%3D1",
    )
    expect(alvoDaTelaDeEntrada("/entrar/cidade", "/app/voce", naEntrada)).toBeNull()
    expect(alvoDaTelaDeEntrada("/entrar/nao-existe", "/app/voce", visitante)).toBe(
      "/entrar?redirect=%2Fapp%2Fvoce",
    )
    expect(alvoDaTelaDeEntrada("/entrar/nao-existe", "https://exemplo.invalid", visitante)).toBe(
      "/entrar",
    )
    expect(alvoDaTelaDeEntrada("/entrar", "/app/voce", conta)).toBe("/voce")
    expect(alvoDaTelaDeEntrada("/entrar", "https://exemplo.invalid", conta)).toBe("/")
  })

  it("devolve para o caminho do roteador quando o retorno é do próprio app", () => {
    expect(destinoDoRetorno("/app/voce")).toBe("/voce")
    expect(destinoDoRetorno("/app/comunidade?aba=1#topo")).toBe("/comunidade?aba=1#topo")
    expect(destinoDoRetorno("/app/")).toBe("/")
  })

  it("devolve o endereço do Next para painel e grupo", () => {
    expect(destinoDoRetorno("/admissions?tab=pendentes")).toBe("/admissions?tab=pendentes")
    expect(destinoDoRetorno("/reports/60000000-0000-4000-8000-000000000001?estado=aberto")).toBe(
      "/reports/60000000-0000-4000-8000-000000000001?estado=aberto",
    )
    expect(destinoDoRetorno(`/invite/${"a".repeat(64)}`)).toBe("/")
    expect(destinoDoRetorno("/groups/60000000-0000-4000-8000-000000000001?origem=app")).toBe(
      "/groups/60000000-0000-4000-8000-000000000001?origem=app",
    )
    expect(destinoDoRetorno("/admissionsx")).toBe("/")
  })

  it("no aparelho o painel não abre: cai no início do app", () => {
    expect(destinoDoRetorno("/admissions", true)).toBe("/")
    expect(destinoDoRetorno("/admissions?tab=pendentes", true)).toBe("/")
    expect(destinoDoRetorno("/app/voce", true)).toBe("/voce")
    expect(navegacaoDoRetorno("/admissions", true)).toEqual({ href: "/", completa: false })
  })

  it("separa a navegação do roteador da troca de página inteira", () => {
    expect(navegacaoDoRetorno("/app/voce?aba=1")).toEqual({
      href: "/voce?aba=1",
      completa: false,
    })
    expect(navegacaoDoRetorno("/admissions?tab=pendentes")).toEqual({
      href: "/admissions?tab=pendentes",
      completa: true,
    })
    expect(navegacaoDoRetorno("https://exemplo.invalid")).toEqual({
      href: "/",
      completa: false,
    })
    expect(retornoDeOutraAplicacao("/admissions")).toBe(true)
    expect(retornoDeOutraAplicacao("/app/voce")).toBe(false)
    expect(retornoDeOutraAplicacao("https://exemplo.invalid")).toBe(false)
  })

  it("não devolve quem tem sessão não operador ao ciclo da entrada", () => {
    expect(destinoDoRetorno("/admissions", false)).not.toBe("/entrar")
    expect(destinoDoRetorno("/admissions", false).startsWith("/app/entrar")).toBe(false)
  })

  it("recusa endereço externo ou fora do app e cai no Explorar", () => {
    for (const externo of [
      "https://exemplo.invalid/app/voce",
      "http://exemplo.invalid",
      "//exemplo.invalid/app/voce",
      "/app//exemplo.invalid",
      "javascript:alert(1)",
      "/app/../login",
      "/login",
      "\\app\\voce",
      "/app",
      "",
      null,
      undefined,
      42,
    ]) {
      expect(destinoDoRetorno(externo), String(externo)).toBe("/")
    }
  })
})

describe("moldura e Voltar do aparelho", () => {
  it("cada aba guarda a própria rolagem e o zero limpa a posição", () => {
    limparRolagens()
    guardarRolagem("/", 240)
    guardarRolagem("/voce", 80)
    expect(lerRolagem("/")).toBe(240)
    expect(lerRolagem("/voce")).toBe(80)
    expect(lerRolagem("/comunidade")).toBe(0)
    guardarRolagem("/", 0)
    expect(lerRolagem("/")).toBe(0)
    expect(rolagemQueCabe(400, 1200, 800)).toBe(400)
    expect(rolagemQueCabe(400, 300, 800)).toBe(0)
    expect(rolagemQueCabe(400, 500, 100)).toBe(400)
    expect(rolagemQueCabe(400, 200, 100)).toBe(100)
    limparRolagens()
  })

  it("o Voltar do aparelho volta no histórico ou sai do app", () => {
    let voltou = 0
    let saiu = 0
    aoVoltarNoAparelho(
      true,
      () => {
        voltou += 1
      },
      () => {
        saiu += 1
      },
    )
    aoVoltarNoAparelho(
      false,
      () => {
        voltou += 1
      },
      () => {
        saiu += 1
      },
    )
    expect(voltou).toBe(1)
    expect(saiu).toBe(1)
  })

  it("cada rota tem seu título de página", () => {
    expect(tituloDaPagina("/")).toBe("Explorar · Bivaque")
    expect(tituloDaPagina("/inicio")).toBe("Explorar · Bivaque")
    expect(tituloDaPagina("/comunidade")).toBe("Comunidade · Bivaque")
    expect(tituloDaPagina("/negocios")).toBe("Negócios · Bivaque")
    expect(tituloDaPagina("/voce")).toBe("Você · Bivaque")
    expect(tituloDaPagina("/entrar")).toBe("Entrar · Bivaque")
    expect(tituloDaPagina("/entrar/cidade")).toBe("Entrar · Bivaque")
    expect(tituloDaPagina("/nao-existe")).toBe("Página não encontrada · Bivaque")
  })
})
