import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { mensagemDoPedidoDeConvite } from "@/src/entrada/pedido-de-convite"
import { PedirChave } from "@/src/telas/entrada/PedirChave"
import { AVISO_DO_CONVITE } from "@/src/voce/familia"

const tela = renderToStaticMarkup(
  createElement(
    QueryClientProvider,
    { client: new QueryClient() },
    createElement(PedirChave, { conectado: true, tenho: () => {}, voltar: () => {} }),
  ),
)

describe("pedir o convite ao militar", () => {
  it("a mensagem leva o e-mail de quem pede e o caminho que existe em Você", () => {
    const mensagem = mensagemDoPedidoDeConvite(" ana@exemplo.com ")
    expect(mensagem).toContain("convide este e-mail: ana@exemplo.com")
    expect(mensagem).toContain("toque em Você, em Chave Familiar")
    expect(mensagem).toContain("e-mail funcional, ou um documento")
    expect(mensagemDoPedidoDeConvite("")).toContain("convide o meu e-mail")
  })

  it("nunca pede ao militar uma chave que ele não vê (negativo)", () => {
    expect(mensagemDoPedidoDeConvite("ana@exemplo.com")).not.toMatch(
      /mande a chave|oito caracteres/i,
    )
    expect(tela).not.toMatch(/Peça a chave|mande a chave/i)
  })

  it("a tela diz onde a chave chega e pede o e-mail", () => {
    expect(tela).toContain("a chave chega para você")
    expect(tela).toContain("Seu e-mail")
    expect(tela).toContain("Entre no Bivaque com este mesmo e-mail.")
  })

  it("quem convida lê que a chave vai direto ao familiar", () => {
    expect(AVISO_DO_CONVITE).toContain("esse mesmo endereço")
    expect(AVISO_DO_CONVITE).toContain("Você não precisa mandar nada")
  })
})
