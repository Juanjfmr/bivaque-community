import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { consultaDeOpcoes, contarOpcoes, QUEM_ATENDE } from "@/src/entrada/opcoes"
import { ATALHOS } from "@/src/inicio/atalhos"
import { PassoResposta } from "@/src/telas/entrada/PassosDoVisitante"

const MANAUS = "1302603"
afterEach(() => vi.unstubAllGlobals())

function responder(status: number, corpo: unknown) {
  const buscar = vi.fn(async (..._pedido: unknown[]) => Response.json(corpo, { status }))
  vi.stubGlobal("fetch", buscar)
  return buscar
}

function tela(precisa: string, total?: number) {
  const cliente = new QueryClient()
  if (total !== undefined) cliente.setQueryData(consultaDeOpcoes(MANAUS, precisa).queryKey, total)
  const nada = () => {}
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: cliente },
      createElement(PassoResposta, {
        precisa,
        cidade: "Manaus",
        cidadeIbge: MANAUS,
        criar: nada,
        entrar: nada,
        voltar: nada,
      }),
    ),
  )
}

describe("a quantidade antes da conta", () => {
  it("todo atalho de negócio tem contagem; usado e texto escrito não vão ao servidor", () => {
    const deNegocio = ATALHOS.filter((a) => a.destino.startsWith("/negocios")).map((a) => a.id)
    expect(Object.keys(QUEM_ATENDE).sort()).toEqual([...deNegocio].sort())
    for (const precisa of ["usado", "texto:chaveiro", ""])
      expect(consultaDeOpcoes(MANAUS, precisa).enabled).toBe(false)
    expect(consultaDeOpcoes("", "comida").enabled).toBe(false)
  })

  it("lê só o total e trata resposta torta como falha", async () => {
    const buscar = responder(200, { total: 67 })
    expect(await contarOpcoes(MANAUS, "comida")).toBe(67)
    expect(String(buscar.mock.calls[0]?.[0])).toContain(
      `/api/app/entry/opcoes?cidade=${MANAUS}&pedido=comida`,
    )
    responder(200, { total: "67" })
    await expect(contarOpcoes(MANAUS, "comida")).rejects.toThrow()
    responder(429, { erro: "limite" })
    await expect(contarOpcoes(MANAUS, "comida")).rejects.toThrow()
  })

  it("mostra a quantidade e quem atende, no singular e no plural", () => {
    const html = tela("comida", 67)
    expect(html).toContain("67 opções para você")
    expect(html).toContain("Quem faz bolo, lanche e marmita em Manaus.")
    expect(tela("comida", 1)).toContain("1 opção para você")
  })

  it("com zero diz que ainda não há, e sem número mantém o convite", () => {
    expect(tela("festa", 0)).toContain("Ainda não temos esse serviço")
    expect(tela("texto:chaveiro")).toContain("Isso aparece com a sua conta")
    expect(tela("usado")).toContain("Os desapegos ficam entre as famílias")
  })
})
