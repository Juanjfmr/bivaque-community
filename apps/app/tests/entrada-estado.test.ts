import { describe, expect, it } from "vitest"
import {
  estadoDoServidor,
  estadoParaServidor,
  paraServidor,
  progressoDoServidor,
  verificacaoDoStatus,
} from "../src/entrada/estado"
import { progressoInicial } from "../src/entrada/estrutura/fluxo"

// A ponte entre o fluxo e o rascunho do servidor: forma fechada na volta,
// filtro na ida. Nenhum dado de sessão ou sensível atravessa.

describe("progresso vindo do servidor", () => {
  it("sem sessão devolve o progresso inicial", () => {
    expect(progressoDoServidor({ autenticado: false })).toEqual(progressoInicial())
  })

  it("monta a etapa e o estado conhecido", () => {
    const progresso = progressoDoServidor({
      autenticado: true,
      progresso: {
        versao: 3,
        etapa: "cidade",
        estado: { cidade: "Manaus", momento: "chegando", convite: false },
      },
    })
    expect(progresso.etapa).toBe("cidade")
    expect(progresso.cidade).toBe("Manaus")
    expect(progresso.momento).toBe("chegando")
    expect(progresso.convite).toBe(false)
  })

  it("v2 é lida por equivalência, sem migration", () => {
    for (const [antiga, nova] of [
      ["previa-cidade", "cidade"],
      ["interesses", "grupos"],
      // Mesma conversão do GET do servidor: avisos era o último passo antigo.
      ["avisos", "inicio"],
      ["porta", "conta"],
    ] as const) {
      const progresso = progressoDoServidor({
        autenticado: true,
        progresso: { versao: 2, etapa: antiga, estado: { cidade: "Manaus" } },
      })
      expect(progresso.etapa).toBe(nova)
      expect(progresso.versao).toBe(3)
    }
  })

  it("versão desconhecida volta ao progresso inicial, com etapa e estado descartados", () => {
    // Negativo (SEC-007, D-2): v3 desconhecida é descartada; v2 é mapeada acima.
    for (const versao of [1, 4, "3", "2", undefined]) {
      const progresso = progressoDoServidor({
        autenticado: true,
        progresso: { versao, etapa: "cidade", estado: { cidade: "Manaus" } },
      })
      expect(progresso).toEqual(progressoInicial())
    }
  })

  it("etapa desconhecida ou fora da forma volta para a Conta", () => {
    const progresso = progressoDoServidor({
      autenticado: true,
      progresso: { versao: 3, etapa: "senha", estado: [] },
    })
    expect(progresso.etapa).toBe("conta")
    expect(progresso.cidade).toBeNull()
  })

  it("descarta chave fora do contrato e valor de tipo errado", () => {
    const estado = estadoDoServidor({
      cidade: 42,
      momento: "morando-fora",
      interesses: ["Saúde", 7],
      nome: { nome: "Ana" },
      cpf: "123",
      email: "a@b.invalid",
    })
    expect(estado).toEqual({ interesses: ["Saúde"] })
  })

  it("preenche Interesses e Grupos quando vêm certos", () => {
    const estado = estadoDoServidor({
      nome: { nome: "Ana", sobrenome: "Souza" },
      interesses: ["Saúde"],
      grupos: ["40000000-0000-4000-8000-000000000010"],
      avisos: "ativados",
    })
    expect(estado).toEqual({
      nome: { nome: "Ana", sobrenome: "Souza" },
      interesses: ["Saúde"],
      grupos: ["40000000-0000-4000-8000-000000000010"],
      avisos: "ativados",
    })
  })

  it("aceita cidade e destino por código IBGE e data de calendário", () => {
    const estado = estadoDoServidor({
      cidade: "Manaus",
      cidadeIbge: "1302603",
      destinoIbge: "3304557",
      dataChegada: "2026-12-01",
      dataSaida: "2027-01-31",
    })
    expect(estado).toEqual({
      cidade: "Manaus",
      cidadeIbge: "1302603",
      destinoIbge: "3304557",
      dataChegada: "2026-12-01",
      dataSaida: "2027-01-31",
    })
  })

  it("descarta código IBGE e data fora do formato canônico", () => {
    const estado = estadoDoServidor({
      cidadeIbge: "130260",
      destinoIbge: 3304557,
      dataChegada: "2026-02-30",
      dataSaida: "31/01/2027",
    })
    expect(estado).toEqual({})
  })
})

describe("estado enviado ao servidor", () => {
  it("leva só o que o rascunho guarda, nunca dado de sessão ou sensível", () => {
    const progresso = {
      ...progressoInicial(),
      etapa: "grupos" as const,
      via: "email" as const,
      emailMascarado: "a***@example.invalid",
      verificacao: "confirmada" as const,
      nome: { nome: "Ana", sobrenome: "Souza" },
      cidade: "Manaus",
      momento: "chegando" as const,
      interesses: ["Saúde"],
      grupos: ["g-1"],
      avisos: "agora-nao" as const,
    }
    expect(estadoParaServidor(progresso)).toEqual({
      nome: { nome: "Ana", sobrenome: "Souza" },
      cidade: "Manaus",
      momento: "chegando",
      interesses: ["Saúde"],
      grupos: ["g-1"],
      avisos: "agora-nao",
    })
    expect(Object.keys(estadoParaServidor(progresso))).not.toContain("cpf")
  })

  it("não inventa chave para caminho de convite", () => {
    const progresso = { ...progressoInicial(), convite: true }
    expect(estadoParaServidor(progresso)).toEqual({ convite: true })
  })

  it("leva cidade, destino e datas canônicos para o rascunho", () => {
    const progresso = {
      ...progressoInicial(),
      cidade: "Manaus",
      cidadeIbge: "1302603",
      momento: "saindo" as const,
      destinoIbge: "3304557",
      dataSaida: "2027-01-31",
    }
    expect(estadoParaServidor(progresso)).toEqual({
      cidade: "Manaus",
      cidadeIbge: "1302603",
      momento: "saindo",
      destinoIbge: "3304557",
      dataSaida: "2027-01-31",
    })
  })

  it("paraServidor devolve versão, etapa e estado", () => {
    const progresso = { ...progressoInicial(), etapa: "grupos" as const, cidade: "Manaus" }
    expect(paraServidor(progresso)).toEqual({
      versao: 3,
      etapa: "grupos",
      estado: { cidade: "Manaus" },
    })
  })
})

describe("status da verificação", () => {
  it("traduz os quatro estados do servidor", () => {
    expect(verificacaoDoStatus("verified")).toBe("confirmada")
    expect(verificacaoDoStatus("pending")).toBe("consultando")
    expect(verificacaoDoStatus("rejected")).toBe("nao-encontrada")
    expect(verificacaoDoStatus("temporary_error")).toBe("portal-fora")
  })

  it("desconhecido ou nulo é não iniciada", () => {
    expect(verificacaoDoStatus(null)).toBe("nao-iniciada")
    expect(verificacaoDoStatus("qualquer")).toBe("nao-iniciada")
  })
})

describe("aceite autêntico do GET da sessão", () => {
  it("aceite true na Conta não cai na tela isolada", () => {
    const progresso = progressoDoServidor({
      autenticado: true,
      aceite: true,
      progresso: { versao: 3, etapa: "conta", estado: {} },
    })
    expect(progresso).toMatchObject({ etapa: "conta", autenticado: true, aceitePendente: false })
  })

  it("aceite false mantém a linha do aceite para a pessoa autenticada", () => {
    const progresso = progressoDoServidor({
      autenticado: true,
      aceite: false,
      progresso: { versao: 3, etapa: "conta", estado: {} },
    })
    expect(progresso).toMatchObject({ autenticado: true, aceitePendente: true })
  })

  it("sem o campo, só o provedor na Conta é tratado como retorno sem aceite", () => {
    const provedor = progressoDoServidor({
      autenticado: true,
      provedor: "google",
      progresso: { versao: 3, etapa: "conta", estado: {} },
    })
    const email = progressoDoServidor({
      autenticado: true,
      progresso: { versao: 3, etapa: "conta", estado: {} },
    })
    expect(provedor.aceitePendente).toBe(true)
    expect(email.aceitePendente).toBe(false)
  })

  it("sem sessão o progresso é anônimo, mesmo com via de convite", () => {
    expect(progressoInicial()).toMatchObject({ autenticado: false, aceitePendente: true })
  })
})

it("retoma a entrada Apple na Conta, com a linha do aceite", () => {
  const progresso = progressoDoServidor({
    autenticado: true,
    provedor: "apple",
    progresso: { versao: 2, etapa: "porta", estado: {} },
  })
  expect(progresso).toMatchObject({ via: "apple", etapa: "conta", aceitePendente: true })
})

it("aceite registrado não se repete na retomada", () => {
  const progresso = progressoDoServidor({
    autenticado: true,
    progresso: { versao: 3, etapa: "cidade", estado: {} },
  })
  expect(progresso.aceitePendente).toBe(false)
})
