import { describe, expect, it } from "vitest"
import { recorteDoNegocio } from "web/lib/providers/app-negocios"

const vazio = {
  bairros: [],
  modos: [],
  pagamentos: [],
  temHorario: false,
  servicos: 0,
  fotos: 0,
}

describe("ordem Mais completos", () => {
  it("citado por família vale mais do que tudo o que o dono preenche", () => {
    const cheio = { ...vazio, bairros: ["Centro"], temHorario: true, servicos: 9, fotos: 40 }
    const semIndicacao = recorteDoNegocio({ descricao: "Faz tudo", indicacoes: 0 }, cheio)
    const indicado = recorteDoNegocio({ descricao: null, indicacoes: 1 }, vazio)
    expect(semIndicacao.completo).toBe(15)
    expect(indicado.completo).toBe(20)
    expect(recorteDoNegocio({ descricao: null, indicacoes: 0 }).completo).toBe(0)
  })

  it("cartão é débito ou crédito; o resto do pagamento não sai na lista", () => {
    const com = (pagamentos: string[]) =>
      recorteDoNegocio({ descricao: null, indicacoes: 0 }, { ...vazio, pagamentos })
    expect(com(["pix", "dinheiro"]).aceitaCartao).toBe(false)
    expect(com(["credito"]).aceitaCartao).toBe(true)
    expect(com(["credito"])).not.toHaveProperty("pagamentos")
  })
})
