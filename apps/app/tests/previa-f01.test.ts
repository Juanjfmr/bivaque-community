import { describe, expect, it } from "vitest"
import {
  caminho,
  concluir,
  contagemPublica,
  cpfValido,
  etapaAnterior,
  fracaoDoProgresso,
  mascararCpf,
  type Progresso,
  progressoInicial,
  receberVerificacao,
  voltar,
} from "@/src/previa-f01/fluxo"
import { sugerirGrupos } from "@/src/previa-f01/servidor-simulado"

/** Anda pelo fluxo concluindo etapas até chegar na etapa pedida. */
function ate(alvo: Progresso["etapa"], inicio: Progresso, mudancas: Partial<Progresso> = {}) {
  let p = inicio
  for (let passo = 0; passo < 30 && p.etapa !== alvo; passo++) p = concluir(p, mudancas)
  return p
}

describe("ENTRA-001 — ordem das quatro etapas", () => {
  it("conta, vínculo, cidade, grupos e fim", () => {
    expect(caminho({ ...progressoInicial(), via: "email" })).toEqual([
      "conta",
      "vinculo",
      "cidade",
      "grupos",
      "inicio",
    ])
  })

  it("Google e Apple não passam por e-mail e código (ficam dentro da Conta)", () => {
    expect(concluir(progressoInicial(), { via: "google" }).etapa).toBe("vinculo")
    expect(concluir(progressoInicial(), { via: "apple" }).etapa).toBe("vinculo")
  })

  it("não tem etapa de Negócio, prévia da cidade, interesses, combinado nem avisos", () => {
    const lista: readonly string[] = caminho({ ...progressoInicial(), via: "email" })
    for (const antiga of ["negocio", "previa-cidade", "interesses", "combinado", "avisos"]) {
      expect(lista).not.toContain(antiga)
    }
  })

  it("convite familiar pula vínculo e cidade", () => {
    const p = concluir(progressoInicial(), { via: "email", convite: true })
    expect(caminho(p)).toEqual(["conta", "grupos", "inicio"])
    expect(ate("grupos", p).etapa).toBe("grupos")
  })
})

describe("ENTRA-001 — verificação e retomada", () => {
  it("o resultado atualiza o estado sem criar etapa de espera", () => {
    const p = receberVerificacao(progressoInicial(), "consultando")
    expect(p.etapa).toBe("conta")
    expect(p.verificacao).toBe("consultando")
    expect(caminho(p)).not.toContain("verificacao")
  })

  it("vínculo confirmado segue para cidade; análise decide o próximo passo na tela", () => {
    const noVinculo = concluir(progressoInicial(), { via: "email" })
    expect(concluir(noVinculo, { verificacao: "confirmada" }).etapa).toBe("cidade")
    expect(concluir(noVinculo, { verificacao: "documento-em-analise", etapa: "inicio" }).etapa).toBe(
      "inicio",
    )
  })

  it("volta de cidade para vínculo e de grupos para cidade", () => {
    const naCidade = ate("cidade", progressoInicial(), { via: "email" })
    expect(voltar(naCidade).etapa).toBe("vinculo")
    const nosGrupos = ate("grupos", progressoInicial(), { via: "email" })
    expect(voltar(nosGrupos).etapa).toBe("cidade")
  })

  it("a barra é única e cresce a cada um dos quatro passos", () => {
    const a = progressoInicial()
    const b = concluir(a, { via: "email" })
    const c = concluir(b, { verificacao: "confirmada" })
    expect(fracaoDoProgresso(a)).toBe(1 / 5)
    expect(fracaoDoProgresso(b)).toBe(2 / 5)
    expect(fracaoDoProgresso(c)).toBe(3 / 5)
    expect(etapaAnterior(a)).toBeNull()
  })
})

describe("F01 — contagem pública da cidade", () => {
  it("não mostra abaixo do mínimo", () => {
    expect(contagemPublica(0)).toBeNull()
    expect(contagemPublica(9)).toBeNull()
  })

  it("mostra em faixas, nunca o número exato", () => {
    expect(contagemPublica(10)).toBe("mais de 10")
    expect(contagemPublica(37)).toBe("mais de 25")
    expect(contagemPublica(1340)).toBe("mais de 1.000")
    expect(contagemPublica(1340)).not.toContain("1340")
  })
})

describe("F01 — CPF", () => {
  it("valida os dígitos verificadores", () => {
    expect(cpfValido("529.982.247-25")).toBe(true)
    expect(cpfValido("529.982.247-24")).toBe(false)
    expect(cpfValido("1".repeat(11))).toBe(false)
    expect(cpfValido("123")).toBe(false)
  })

  it("aplica a máscara enquanto digita", () => {
    expect(mascararCpf("52998224725")).toBe("529.982.247-25")
    expect(mascararCpf("5299")).toBe("529.9")
  })

  it("o progresso nunca guarda o CPF", () => {
    const p = ate("cidade", progressoInicial(), { via: "email" })
    expect(JSON.stringify(p)).not.toMatch(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/)
  })
})

describe("F01 — sugestões de grupos", () => {
  it("põe o grupo do momento primeiro e explica cada sugestão", () => {
    const sugestoes = sugerirGrupos(["Pets"], "chegando")
    expect(sugestoes[0]?.grupo.id).toBe("chegadas")
    expect(sugestoes.find((s) => s.grupo.id === "pets")?.motivo).toBe("Porque você marcou Pets")
    expect(sugestoes.every((s) => s.motivo.length > 0)).toBe(true)
  })
})
