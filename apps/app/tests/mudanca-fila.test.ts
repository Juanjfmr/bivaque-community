import { beforeEach, describe, expect, it, vi } from "vitest"
import { executarEnvioDaConta } from "@/src/mudanca/fila"
import { escopoDaConta, fixarEscopoDaConta } from "@/src/sessao/cache"

const CONTA_A = "a".repeat(32)
const CONTA_B = "b".repeat(32)

beforeEach(() => {
  fixarEscopoDaConta(CONTA_A)
})

describe("envio da fila da Minha Mudança preso à conta", () => {
  it("não envia nem avisa nada da conta A depois que a sessão vira B", async () => {
    const escopoDoEnvio = escopoDaConta()
    fixarEscopoDaConta(CONTA_B)
    const requisicao = vi.fn(async () => ({ mes: "03/2027", feitos: [], dispensados: [] }))
    const aoResponder = vi.fn()
    const aoFalhar = vi.fn()
    const aoConcluir = vi.fn()
    const resultado = await executarEnvioDaConta({
      escopoDoEnvio,
      requisicao,
      aoResponder,
      aoFalhar,
      aoConcluir,
    })
    expect(resultado).toBeNull()
    expect(requisicao).not.toHaveBeenCalled()
    expect(aoResponder).not.toHaveBeenCalled()
    expect(aoFalhar).not.toHaveBeenCalled()
    expect(aoConcluir).not.toHaveBeenCalled()
  })

  it("resposta que volta depois da troca de conta não é entregue nem gravada", async () => {
    let responder: (valor: { mes: null; feitos: string[]; dispensados: string[] }) => void =
      () => {}
    const pendente = new Promise<{ mes: null; feitos: string[]; dispensados: string[] }>(
      (resolver) => {
        responder = resolver
      },
    )
    const escopoDoEnvio = escopoDaConta()
    const aoResponder = vi.fn()
    const aoFalhar = vi.fn()
    const aoConcluir = vi.fn()
    const envio = executarEnvioDaConta({
      escopoDoEnvio,
      requisicao: () => pendente,
      aoResponder,
      aoFalhar,
      aoConcluir,
    })
    fixarEscopoDaConta(CONTA_B)
    responder({ mes: null, feitos: [], dispensados: [] })
    expect(await envio).toBeNull()
    expect(aoResponder).not.toHaveBeenCalled()
    expect(aoFalhar).not.toHaveBeenCalled()
    expect(aoConcluir).not.toHaveBeenCalled()
  })

  it("falha depois de sair da tela avisa na mesma conta; o sucesso não mostra aviso", async () => {
    const escopoDoEnvio = escopoDaConta()
    const erro = new Error("sem rede")
    const aoFalhar = vi.fn()
    const aoConcluir = vi.fn()
    const perdeu = await executarEnvioDaConta({
      escopoDoEnvio,
      requisicao: () => Promise.reject(erro),
      aoResponder: vi.fn(),
      aoFalhar,
      aoConcluir,
      estaNaTela: () => false,
    })
    expect(perdeu).toBeNull()
    expect(aoFalhar).toHaveBeenCalledWith(erro)
    expect(aoConcluir).not.toHaveBeenCalled()

    const resposta = { mes: "03/2027", feitos: [], dispensados: [] }
    const aoResponder = vi.fn()
    const aoConcluirSucesso = vi.fn()
    const ganhou = await executarEnvioDaConta({
      escopoDoEnvio,
      requisicao: async () => resposta,
      aoResponder,
      aoFalhar: vi.fn(),
      aoConcluir: aoConcluirSucesso,
      estaNaTela: () => false,
    })
    expect(ganhou).toEqual(resposta)
    expect(aoResponder).toHaveBeenCalledWith(resposta)
    expect(aoConcluirSucesso).not.toHaveBeenCalled()
  })
})
