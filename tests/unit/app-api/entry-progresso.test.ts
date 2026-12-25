import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
  ETAPAS_DO_FLUXO,
  LIMITE_DO_ESTADO,
  progressoDaLinha,
  progressoInicial,
  VERSAO_DO_FLUXO,
  validarProgresso,
} from "web/lib/app-api/entry-progresso"

// A rota é a única escritora do rascunho: esta validação é a fronteira entre o
// corpo do cliente e o JSONB no banco. Cada regra tem caso positivo e negativo.
//
// ENTRA-001 (ADR-20261122 D-1/D-2): a leitura converte v2→v3, a escrita continua
// aceitando só a versão atual. As duas direções são provadas separadamente.

describe("o fluxo v3 tem quatro passos e o fim", () => {
  it("a lista é exatamente conta, vinculo, cidade, grupos e inicio", () => {
    expect([...ETAPAS_DO_FLUXO]).toEqual(["conta", "vinculo", "cidade", "grupos", "inicio"])
  })

  it("o progresso inicial é a conta, na versão do fluxo", () => {
    expect(progressoInicial()).toEqual({ versao: VERSAO_DO_FLUXO, etapa: "conta", estado: {} })
  })

  it("o app só usa passos v3 ou marcadores v2 conhecidos", () => {
    // Guarda anti-drift re-especificada: a igualdade da lista v2 não vale mais,
    // mas nenhuma frente pode inventar um terceiro vocabulário de etapas.
    const fluxo = readFileSync(
      join(
        import.meta.dirname,
        "..",
        "..",
        "..",
        "apps",
        "app",
        "src",
        "entrada",
        "estrutura",
        "fluxo.ts",
      ),
      "utf8",
    )
    const doApp = [...fluxo.matchAll(/id: "([a-z-]+)",\s*noProgresso:/g)].map(
      (achado) => achado[1] as string,
    )
    const conhecidas = new Set<string>([
      ...ETAPAS_DO_FLUXO,
      "porta",
      "email",
      "codigo",
      "aceite",
      "cpf",
      "nome",
      "verificacao",
      "documento",
      "previa-cidade",
      "interesses",
      "combinado",
      "avisos",
    ])
    for (const id of doApp) {
      expect(conhecidas.has(id), id).toBe(true)
    }
  })
})

describe("a leitura converte marcadores v2 para v3 sem migration", () => {
  it.each([
    ["porta", "conta"],
    ["email", "conta"],
    ["codigo", "conta"],
    ["aceite", "conta"],
    ["cpf", "vinculo"],
    ["nome", "vinculo"],
    ["verificacao", "vinculo"],
    ["documento", "vinculo"],
    ["cidade", "vinculo"],
    ["previa-cidade", "vinculo"],
    ["interesses", "vinculo"],
    ["combinado", "vinculo"],
    ["avisos", "vinculo"],
    ["inicio", "vinculo"],
  ])("sem vínculo, a etapa v2 %s nunca passa de Vínculo (%s)", (etapaV2, esperado) => {
    const resultado = progressoDaLinha({ versao: 2, etapa: etapaV2, estado: {} }, false)
    expect(resultado).toEqual({ versao: VERSAO_DO_FLUXO, etapa: esperado, estado: {} })
  })

  it.each([
    ["previa-cidade", "grupos"],
    ["cidade", "grupos"],
    ["interesses", "grupos"],
    ["combinado", "grupos"],
    ["avisos", "inicio"],
    ["inicio", "inicio"],
  ])("com vínculo, o marcador v2 %s retoma em %s", (etapaV2, esperado) => {
    const resultado = progressoDaLinha({ versao: 2, etapa: etapaV2, estado: {} }, true)
    expect(resultado).toEqual({ versao: VERSAO_DO_FLUXO, etapa: esperado, estado: {} })
  })

  it("marcadores legados gravados pelo servidor na versão 3 também são lidos", () => {
    for (const etapa of ["interesses", "combinado", "avisos"]) {
      expect(progressoDaLinha({ versao: 3, etapa, estado: {} }, true).etapa, etapa).toBe(
        etapa === "avisos" ? "inicio" : "grupos",
      )
    }
  })

  it("etapa v3 é preservada quando não há vínculo", () => {
    for (const etapa of ["conta", "vinculo"] as const) {
      expect(progressoDaLinha({ versao: VERSAO_DO_FLUXO, etapa, estado: {} }, false).etapa).toBe(
        etapa,
      )
    }
  })

  it.each([4, "3", undefined, null, 2.5])(
    "versão desconhecida %s é descartada, não migrada",
    (versao) => {
      const vazia = progressoInicial()
      expect(progressoDaLinha({ versao, etapa: "cidade", estado: {} }, false)).toEqual(vazia)
    },
  )

  it("etapa fora da forma e estado com campo proibido são descartados na leitura", () => {
    expect(progressoDaLinha({ versao: 2, etapa: "etapa-inexistente", estado: {} }, false)).toEqual(
      progressoInicial(),
    )
    expect(progressoDaLinha({ versao: 2, etapa: "cidade", estado: { cpf: "123" } }, false)).toEqual(
      progressoInicial(),
    )
    expect(
      progressoDaLinha({ versao: VERSAO_DO_FLUXO, etapa: "conta", estado: { cpf: "123" } }, true),
    ).toEqual({ versao: VERSAO_DO_FLUXO, etapa: "inicio", estado: {} })
  })

  it("o estado válido sobrevive à conversão sem campo novo", () => {
    expect(
      progressoDaLinha(
        { versao: 2, etapa: "cidade", estado: { cidade: " Manaus ", momento: "chegando" } },
        false,
      ),
    ).toEqual({
      versao: VERSAO_DO_FLUXO,
      etapa: "vinculo",
      estado: { cidade: "Manaus", momento: "chegando" },
    })
  })
})

describe("progresso válido no PUT", () => {
  it("aceita o mínimo: versão e etapa, sem estado", () => {
    expect(validarProgresso({ versao: VERSAO_DO_FLUXO, etapa: "conta" })).toEqual({
      ok: true,
      progresso: { versao: VERSAO_DO_FLUXO, etapa: "conta", estado: {} },
    })
  })

  it("aceita o estado completo e devolve só as chaves conhecidas, sem espaços nas pontas", () => {
    const resultado = validarProgresso({
      versao: VERSAO_DO_FLUXO,
      etapa: "grupos",
      estado: {
        nome: { nome: "  Ana ", sobrenome: "Souza " },
        cidade: " Manaus ",
        momento: "chegando",
        interesses: [" Saúde", "Escola e creche "],
        grupos: ["40000000-0000-4000-8000-000000000010"],
        avisos: "ativados",
        convite: false,
      },
    })
    expect(resultado).toEqual({
      ok: true,
      progresso: {
        versao: VERSAO_DO_FLUXO,
        etapa: "grupos",
        estado: {
          nome: { nome: "Ana", sobrenome: "Souza" },
          cidade: "Manaus",
          momento: "chegando",
          interesses: ["Saúde", "Escola e creche"],
          grupos: ["40000000-0000-4000-8000-000000000010"],
          avisos: "ativados",
          convite: false,
        },
      },
    })
  })

  it("aceita o modelo canônico da cidade: código IBGE e data de calendário", () => {
    const resultado = validarProgresso({
      versao: VERSAO_DO_FLUXO,
      etapa: "cidade",
      estado: {
        cidade: "Manaus",
        cidadeIbge: "1302603",
        momento: "saindo",
        destinoIbge: "3304557",
        dataSaida: "2027-01-31",
      },
    })
    expect(resultado).toEqual({
      ok: true,
      progresso: {
        versao: VERSAO_DO_FLUXO,
        etapa: "cidade",
        estado: {
          cidade: "Manaus",
          cidadeIbge: "1302603",
          momento: "saindo",
          destinoIbge: "3304557",
          dataSaida: "2027-01-31",
        },
      },
    })
  })

  it("aceita data de chegada válida", () => {
    const resultado = validarProgresso({
      versao: VERSAO_DO_FLUXO,
      etapa: "cidade",
      estado: { cidadeIbge: "1302603", momento: "chegando", dataChegada: "2026-12-01" },
    })
    expect(resultado.ok).toBe(true)
  })
})

describe("progresso recusado no PUT", () => {
  it("corpo que não é objeto", () => {
    for (const corpo of [null, undefined, [], "x", 2]) {
      expect(validarProgresso(corpo), String(corpo)).toEqual({
        ok: false,
        motivo: "corpo-invalido",
      })
    }
  })

  it("versão diferente da atual é recusada, inclusive a v2 antiga e a futura", () => {
    // A conversão v2→v3 vale só para a leitura; o PUT não aceita versão antiga.
    for (const versao of [VERSAO_DO_FLUXO - 1, VERSAO_DO_FLUXO + 1, 1, 999]) {
      expect(validarProgresso({ versao, etapa: "conta" }), String(versao)).toEqual({
        ok: false,
        motivo: "versao-invalida",
      })
    }
  })

  it("sobrenome vazio é aceito, nome vazio não", () => {
    const aceito = validarProgresso({
      versao: VERSAO_DO_FLUXO,
      etapa: "vinculo",
      estado: { nome: { nome: "Madonna", sobrenome: "" } },
    })
    expect(aceito).toEqual({
      ok: true,
      progresso: {
        versao: VERSAO_DO_FLUXO,
        etapa: "vinculo",
        estado: { nome: { nome: "Madonna", sobrenome: "" } },
      },
    })
    expect(
      validarProgresso({
        versao: VERSAO_DO_FLUXO,
        etapa: "vinculo",
        estado: { nome: { nome: "", sobrenome: "Souza" } },
      }),
    ).toEqual({ ok: false, motivo: "estado-invalido" })
  })

  it("versão fora da faixa ou que não é inteiro ou número", () => {
    for (const versao of [0, 1001, 2.5, "3", undefined, null]) {
      expect(validarProgresso({ versao, etapa: "conta" }), String(versao)).toEqual({
        ok: false,
        motivo: "versao-invalida",
      })
    }
  })

  it("etapa fora da lista do fluxo, incluindo as etapas antigas", () => {
    for (const etapa of ["CPF", "xyz", "", 3, "porta", "previa-cidade", "interesses"]) {
      expect(validarProgresso({ versao: VERSAO_DO_FLUXO, etapa }), String(etapa)).toEqual({
        ok: false,
        motivo: "etapa-invalida",
      })
    }
  })

  it("estado que não é objeto ou chave desconhecida", () => {
    expect(validarProgresso({ versao: VERSAO_DO_FLUXO, etapa: "conta", estado: [] })).toEqual({
      ok: false,
      motivo: "estado-invalido",
    })
    expect(
      validarProgresso({ versao: VERSAO_DO_FLUXO, etapa: "conta", estado: { outra: 1 } }),
    ).toEqual({ ok: false, motivo: "estado-invalido" })
  })

  it("campos de estado com tipo ou forma errados", () => {
    const casos = [
      { nome: "Ana" },
      { nome: { nome: "", sobrenome: "Souza" } },
      { nome: { nome: "Ana" } },
      { cidade: 42 },
      { momento: "morando-fora" },
      { interesses: "Saúde" },
      { interesses: ["x".repeat(61)] },
      { grupos: ["ok", 2] },
      { avisos: "talvez" },
      { convite: "sim" },
      // Modelo canônico: código IBGE de 7 dígitos e data de calendário real.
      { cidadeIbge: "130260" },
      { cidadeIbge: "130260A" },
      { cidadeIbge: 1302603 },
      { destinoIbge: "930455" },
      { dataChegada: "2026-02-30" },
      { dataChegada: "31/01/2027" },
      { dataSaida: "2027-13-01" },
      { dataSaida: 20270131 },
    ]
    for (const estado of casos) {
      expect(
        validarProgresso({ versao: VERSAO_DO_FLUXO, etapa: "conta", estado }),
        JSON.stringify(estado),
      ).toEqual({ ok: false, motivo: "estado-invalido" })
    }
  })

  it("dado sensível nunca entra no rascunho", () => {
    for (const chave of ["cpf", "CPF", "documento", "senha", "token", "email", "payload"]) {
      expect(
        validarProgresso({ versao: VERSAO_DO_FLUXO, etapa: "conta", estado: { [chave]: "123" } }),
        chave,
      ).toEqual({ ok: false, motivo: "campo-proibido" })
    }
  })

  it("rascunho grande demais é recusado", () => {
    const grupos = Array.from({ length: 100 }, (_, indice) => `${indice}`.padEnd(60, "x"))
    const resultado = validarProgresso({
      versao: VERSAO_DO_FLUXO,
      etapa: "grupos",
      estado: { grupos },
    })
    expect(resultado).toEqual({ ok: false, motivo: "grande-demais" })
    expect(JSON.stringify({ grupos }).length).toBeGreaterThan(LIMITE_DO_ESTADO)
  })
})

describe("bairro no rascunho", () => {
  const comBairro = (bairro: unknown) =>
    validarProgresso({ versao: VERSAO_DO_FLUXO, etapa: "cidade", estado: { bairro } })

  it("guarda o nome limpo", () => {
    expect(comBairro("  Parque  10 ")).toMatchObject({
      ok: true,
      progresso: { estado: { bairro: "Parque 10" } },
    })
  })

  it.each(["69078-000", "529.982.247-25", "", "x".repeat(81), 10, null])(
    "recusa CEP, CPF e valor fora da forma (%s)",
    (bairro) => {
      expect(comBairro(bairro)).toEqual({ ok: false, motivo: "estado-invalido" })
    },
  )
})
